// Client side of the local Java runner (`npm run runner`, scripts/runner.mjs). Only used on user
// action: nothing is fetched on page load.

export type RunResult = {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
  /** The runner's time limit (10 s unless configured). */
  limitMs?: number;
};
export type RunnerProblem = 'unreachable' | 'busy' | 'failed';
export type RunnerResponse<T> =
  { ok: true; value: T } | { ok: false; problem: RunnerProblem; message?: string };

export const RUNNER_COMMAND = 'npm run runner';

/** The runner's address: build-time `NEXT_PUBLIC_RUNNER_URL`, overridable at runtime (tests). */
export function runnerUrl(): string {
  const override =
    typeof window !== 'undefined'
      ? (window as { __JAVELIN_RUNNER_URL__?: string }).__JAVELIN_RUNNER_URL__
      : undefined;
  return (override ?? process.env.NEXT_PUBLIC_RUNNER_URL ?? 'http://127.0.0.1:3662').replace(/\/$/, '');
}

/** "Edit & run" only makes sense where a runner can exist: on this machine, or when forced. */
export function runnerEnabled(): boolean {
  if (process.env.NEXT_PUBLIC_RUNNER === '1') return true;
  if (typeof window === 'undefined') return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

async function call<T>(path: string, init?: RequestInit, timeoutMs = 20_000): Promise<RunnerResponse<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${runnerUrl()}${path}`, { ...init, signal: ctrl.signal, cache: 'no-store' });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (res.status === 429) return { ok: false, problem: 'busy', message: data.error };
    if (!res.ok) return { ok: false, problem: 'failed', message: data.error ?? `HTTP ${res.status}` };
    return { ok: true, value: data };
  } catch {
    // Connection refused, or blocked by CORS (this page's origin isn't allowed): same remedy.
    return { ok: false, problem: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export function checkRunner() {
  return call<{ ok: boolean; java: string }>('/health', undefined, 4000);
}

export function runOnRunner(code: string, file?: string) {
  return call<RunResult>('/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, file }),
  });
}

/** Lines compared without trailing whitespace, like scripts/verify-snippets.mjs. */
export function sameOutput(a: string, b: string) {
  const norm = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\s+$/, '');
  return norm(a) === norm(b);
}

// Edits are kept per snippet in this browser until "Reset".
const editKey = (id: string) => `javelin:edit:v1:${id}`;

export function loadEdit(id: string): string | null {
  try {
    return localStorage.getItem(editKey(id));
  } catch {
    return null;
  }
}

export function saveEdit(id: string, code: string | null) {
  try {
    if (code === null) localStorage.removeItem(editKey(id));
    else localStorage.setItem(editKey(id), code);
  } catch {
    // Storage unavailable: edits last for this page view.
  }
}

/** Stable id of a snippet: FNV-1a of its file name and code. */
export function snippetId(code: string, file?: string): string {
  let h = 0x811c9dc5;
  const s = `${file ?? ''}\n${code}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
