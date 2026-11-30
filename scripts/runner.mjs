// Local Java runner for the "Edit & run" code blocks. No dependencies: `node scripts/runner.mjs`.
//
// It runs code on this machine, so it only talks to the Javelin pages you allow:
// - it listens on 127.0.0.1 only (never on the network);
// - the Host header must be 127.0.0.1:<port> or localhost:<port> (blocks DNS rebinding);
// - every request needs an Origin from the allow list (RUNNER_ORIGINS, comma-separated;
//   defaults to the dev server on port 3660); anything else gets 403, and CORS headers are only
//   ever sent back to allowed origins;
// - JSON only, bodies and code capped at 64 KB, 10 s per run, at most 2 runs at once.
//
// Env: RUNNER_PORT (3662), RUNNER_ORIGINS, RUNNER_TIMEOUT_MS (10000), RUNNER_JAVA (java).
import { spawn, execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_ORIGINS = ['http://localhost:3660', 'http://127.0.0.1:3660'];
const MAX_CODE = 64 * 1024;
const MAX_BODY = MAX_CODE * 2 + 1024; // JSON escaping can double the size of the code
const MAX_OUTPUT = 64 * 1024;
const MAX_CONCURRENT = 2;
const MAX_QUEUE = 8;

const TYPE_DECL =
  /^(?:@\w+(?:\([^)]*\))?\s+)*(?:public\s+)?(?:(?:abstract|final|sealed|non-sealed|static|strictfp)\s+)*(class|interface|enum|record|@interface)\s+([A-Z]\w*)/m;
const PUBLIC_DECL =
  /^(?:@\w+(?:\([^)]*\))?\s+)*public\s+(?:(?:abstract|final|sealed|non-sealed|static|strictfp)\s+)*(?:class|interface|enum|record|@interface)\s+([A-Z]\w*)/m;

/** Same rule as scripts/verify-snippets.mjs: `file` if it is a .java name, else the first public type. */
export function fileNameFor(code, file) {
  const base = typeof file === 'string' ? file.split('/').pop() : '';
  if (base && /^[A-Za-z_$][\w$]*\.java$/.test(base)) return base;
  const pub = code.match(PUBLIC_DECL);
  if (pub) return `${pub[1]}.java`;
  const any = code.match(TYPE_DECL);
  return any ? `${any[2]}.java` : 'Main.java';
}

function capped() {
  let text = '';
  let truncated = false;
  return {
    push(chunk) {
      if (text.length >= MAX_OUTPUT) {
        truncated = true;
        return;
      }
      const s = chunk.toString('utf8');
      if (text.length + s.length > MAX_OUTPUT) {
        text += s.slice(0, MAX_OUTPUT - text.length);
        truncated = true;
      } else text += s;
    },
    get value() {
      return truncated ? `${text}\n… (output truncated at 64 KB)` : text;
    },
  };
}

async function runJava({ code, file }, { java, timeoutMs }) {
  const dir = join(tmpdir(), 'javelin-runner', randomBytes(8).toString('hex'));
  await mkdir(dir, { recursive: true });
  const name = fileNameFor(code, file);
  const started = Date.now();
  try {
    await writeFile(join(dir, name), code, 'utf8');
    return await new Promise((resolve) => {
      const out = capped();
      const err = capped();
      let timedOut = false;
      const child = spawn(java, ['-Dfile.encoding=UTF-8', '-Duser.language=en', '-Duser.country=US', name], {
        cwd: dir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? dir,
          JAVA_HOME: process.env.JAVA_HOME ?? '',
          LANG: 'en_US.UTF-8',
        },
      });
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);
      child.stdout.on('data', (c) => out.push(c));
      child.stderr.on('data', (c) => err.push(c));
      const done = (exitCode, extra = '') => {
        clearTimeout(timer);
        resolve({
          stdout: out.value,
          stderr: err.value + extra,
          exitCode,
          timedOut,
          durationMs: Date.now() - started,
          limitMs: timeoutMs,
          file: name,
        });
      };
      child.on('error', (e) => done(127, `Could not start "${java}": ${e.message}`));
      child.on('close', (codeNum) => done(codeNum ?? (timedOut ? 137 : 1)));
    });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function javaVersion(java) {
  return new Promise((resolve) => {
    execFile(java, ['-version'], { timeout: 5000 }, (error, stdout, stderr) => {
      resolve(error ? null : (stderr || stdout).split('\n')[0].trim());
    });
  });
}

/**
 * Creates the runner server (not listening yet). Options default to the environment.
 * @param {{ port?: number, origins?: string[], timeoutMs?: number, java?: string, log?: (line: string) => void }} [opts]
 */
export function createRunner(opts = {}) {
  const origins = new Set(
    opts.origins ??
      (process.env.RUNNER_ORIGINS
        ? process.env.RUNNER_ORIGINS.split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : DEFAULT_ORIGINS),
  );
  const timeoutMs = opts.timeoutMs ?? Number(process.env.RUNNER_TIMEOUT_MS ?? 10_000);
  const java = opts.java ?? process.env.RUNNER_JAVA ?? 'java';
  const log = opts.log ?? ((line) => console.log(line));

  let running = 0;
  const waiting = [];
  const acquire = () =>
    new Promise((resolve, reject) => {
      if (running < MAX_CONCURRENT) {
        running++;
        resolve();
      } else if (waiting.length < MAX_QUEUE) waiting.push(resolve);
      else reject(new Error('busy'));
    });
  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else running--;
  };

  const server = createServer(async (req, res) => {
    const port = server.address()?.port;
    const send = (status, body, headers = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers,
      });
      res.end(JSON.stringify(body));
    };

    // DNS rebinding: a hostile name resolving to 127.0.0.1 still carries its own Host header.
    const host = req.headers.host;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`)
      return send(403, { error: 'Host not allowed' });

    const origin = req.headers.origin;
    if (!origin || !origins.has(origin)) return send(403, { error: 'Origin not allowed' });
    const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };

    const url = new URL(req.url ?? '/', `http://${host}`);
    const route = `${req.method} ${url.pathname}`;

    if (req.method === 'OPTIONS') {
      if (url.pathname !== '/run' && url.pathname !== '/health')
        return send(404, { error: 'Not found' }, cors);
      res.writeHead(204, {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Private-Network': 'true',
        'Access-Control-Max-Age': '600',
      });
      return res.end();
    }

    if (route === 'GET /health') {
      const version = await javaVersion(java);
      return send(version ? 200 : 503, { ok: !!version, java: version ?? 'java not found on PATH' }, cors);
    }

    if (url.pathname !== '/run') return send(404, { error: 'Not found' }, cors);
    if (req.method !== 'POST')
      return send(405, { error: 'Method not allowed' }, { ...cors, Allow: 'POST, OPTIONS' });
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
      return send(415, { error: 'Content-Type must be application/json' }, cors);
    }

    // Read the body with a hard cap (keep draining past it, so the 413 can still be sent).
    if (Number(req.headers['content-length'] ?? 0) > MAX_BODY) {
      res.setHeader('Connection', 'close');
      req.resume();
      return send(413, { error: 'Request too large (64 KB of code at most)' }, cors);
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    }
    if (size > MAX_BODY) return send(413, { error: 'Request too large (64 KB of code at most)' }, cors);
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return send(400, { error: 'Invalid JSON' }, cors);
    }
    if (!body || typeof body.code !== 'string' || !body.code.trim())
      return send(400, { error: '"code" is required' }, cors);
    if (Buffer.byteLength(body.code, 'utf8') > MAX_CODE)
      return send(413, { error: 'Code too large (64 KB at most)' }, cors);

    try {
      await acquire();
    } catch {
      return send(
        429,
        { error: 'Too many runs at once, try again in a moment' },
        { ...cors, 'Retry-After': '2' },
      );
    }
    try {
      const result = await runJava({ code: body.code, file: body.file }, { java, timeoutMs });
      log(
        `[runner] ${new Date().toISOString()} ${origin} ${result.file} exit=${result.exitCode}${result.timedOut ? ' timeout' : ''} ${result.durationMs}ms`,
      );
      const { file: _file, ...payload } = result;
      void _file;
      return send(200, payload, cors);
    } finally {
      release();
    }
  });
  server.requestTimeout = 30_000;
  return server;
}

// `node scripts/runner.mjs`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.RUNNER_PORT ?? 3662);
  const server = createRunner();
  server.listen(port, '127.0.0.1', async () => {
    const origins = process.env.RUNNER_ORIGINS ?? DEFAULT_ORIGINS.join(', ');
    console.log(
      `[runner] Java runner on http://127.0.0.1:${port} (${(await javaVersion(process.env.RUNNER_JAVA ?? 'java')) ?? 'java not found!'})`,
    );
    console.log(`[runner] accepting pages from: ${origins}`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
