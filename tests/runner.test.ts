// The local Java runner (scripts/runner.mjs): runs code, and refuses everything that isn't an
// allowed Javelin page on this machine.
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createRunner, fileNameFor } from '../scripts/runner.mjs';

const ORIGIN = 'http://127.0.0.1:3660';
let server: ReturnType<typeof createRunner>;
let port = 0;
const logs: string[] = [];

type Res = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  json: Record<string, unknown>;
};

function call(
  method: string,
  path: string,
  opts: { body?: string; headers?: Record<string, string> } = {},
): Promise<Res> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          Host: `127.0.0.1:${port}`,
          Origin: ORIGIN,
          'Content-Type': 'application/json',
          ...opts.headers,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          let json = {};
          try {
            json = data ? JSON.parse(data) : {};
          } catch {
            json = { raw: data };
          }
          resolve({ status: res.statusCode ?? 0, headers: res.headers, json });
        });
      },
    );
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

const run = (code: string, file?: string, headers?: Record<string, string>) =>
  call('POST', '/run', { body: JSON.stringify({ code, file }), headers });

beforeAll(async () => {
  server = createRunner({ origins: [ORIGIN], timeoutMs: 2500, log: (l: string) => logs.push(l) });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('runner: running code', () => {
  test('health reports the Java version', async () => {
    const res = await call('GET', '/health');
    expect(res.status).toBe(200);
    expect(res.json.ok).toBe(true);
    expect(String(res.json.java)).toMatch(/version/);
  });

  test('runs a hello world', async () => {
    const res = await run(
      'public class Hello {\n  public static void main(String[] a) { System.out.println("Hello, Javelin"); }\n}',
    );
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ stdout: 'Hello, Javelin\n', exitCode: 0, timedOut: false });
    expect(typeof res.json.durationMs).toBe('number');
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(logs.at(-1)).toMatch(/Hello\.java exit=0/);
  }, 20_000);

  test('uses the given file name (classes need not be public)', async () => {
    const res = await run(
      'class Points { public static void main(String[] a) { System.out.println(1 + 1); } }',
      'Points.java',
    );
    expect(res.json).toMatchObject({ stdout: '2\n', exitCode: 0 });
  }, 20_000);

  test('returns compile errors in stderr with a non-zero exit', async () => {
    const res = await run('public class Broken { public static void main(String[] a) { int x = "nope"; } }');
    expect(res.status).toBe(200);
    expect(res.json.exitCode).not.toBe(0);
    expect(String(res.json.stderr)).toMatch(/incompatible types/);
  }, 20_000);

  test('kills a program that runs too long', async () => {
    const res = await run('public class Loop { public static void main(String[] a) { while (true) {} } }');
    expect(res.json.timedOut).toBe(true);
    expect(res.json.exitCode).not.toBe(0);
    expect(Number(res.json.durationMs)).toBeLessThan(8000);
  }, 20_000);

  test('file names follow the verifier rule', () => {
    expect(fileNameFor('record A() {}\npublic class B {}', undefined)).toBe('B.java');
    expect(fileNameFor('class A {}', undefined)).toBe('A.java');
    expect(fileNameFor('class A {}', 'src/Main.java')).toBe('Main.java');
    expect(fileNameFor('class A {}', '../../evil.sh')).toBe('A.java');
  });
});

describe('runner: security', () => {
  test('rejects an origin that is not allowed (and sends no CORS headers)', async () => {
    const res = await run('class A {}', undefined, { Origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('rejects a request without Origin', async () => {
    const res = await new Promise<number>((resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port, method: 'GET', path: '/health', headers: { Host: `127.0.0.1:${port}` } },
        (r) => {
          r.resume();
          resolve(r.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(res).toBe(403);
  });

  test('rejects a foreign Host header (DNS rebinding)', async () => {
    const res = await call('GET', '/health', { headers: { Host: `evil.example:${port}` } });
    expect(res.status).toBe(403);
    const other = await call('GET', '/health', { headers: { Host: `127.0.0.1:${port + 1}` } });
    expect(other.status).toBe(403);
  });

  test('rejects a body that is too large', async () => {
    const res = await run(`public class Big { /* ${'x'.repeat(140 * 1024)} */ }`);
    expect(res.status).toBe(413);
  });

  test('rejects code over 64 KB even in a small JSON body', async () => {
    const res = await run(`public class Big { /* ${'é'.repeat(40 * 1024)} */ }`);
    expect(res.status).toBe(413);
  });

  test('accepts JSON only', async () => {
    const res = await call('POST', '/run', {
      body: 'code=1',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(res.status).toBe(415);
    const text = await call('POST', '/run', { body: '{}', headers: { 'Content-Type': 'text/plain' } });
    expect(text.status).toBe(415);
  });

  test('has no other routes or methods', async () => {
    expect((await call('GET', '/')).status).toBe(404);
    expect((await call('GET', '/run')).status).toBe(405);
    expect((await call('POST', '/run', { body: '{' })).status).toBe(400);
  });

  test('answers preflight for allowed origins, with Private Network Access', async () => {
    const res = await call('OPTIONS', '/run', {
      headers: {
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
        'Access-Control-Request-Private-Network': 'true',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-methods']).toMatch(/POST/);
    expect(res.headers['access-control-allow-headers']).toMatch(/Content-Type/i);
    expect(res.headers['access-control-allow-private-network']).toBe('true');

    const bad = await call('OPTIONS', '/run', { headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
