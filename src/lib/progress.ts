'use client';

// Per-browser progress (spec §5): done lessons, best quiz scores, last visited lesson and a short
// list of recent lessons, in one localStorage key. Every access is guarded (private mode, quota,
// disabled storage: the site keeps working, it just forgets). The server and the first client
// render see the empty state, so hydration never mismatches; the stored state fills in right
// after. Other tabs are kept in sync through the `storage` event.
import { useSyncExternalStore } from 'react';

export type QuizScore = { best: number; total: number };
export type Progress = {
  /** ref → time it was marked done */
  done: Record<string, number>;
  quiz: Record<string, QuizScore>;
  last: { ref: string; at: number } | null;
  /** Most recent first, at most 8. */
  recent: string[];
};

export const STORAGE_KEY = 'javelin:progress:v1';
const LOCAL_EVENT = 'javelin:progress';
const EMPTY: Progress = Object.freeze({ done: {}, quiz: {}, last: null, recent: [] }) as Progress;

let cachedRaw: string | null | undefined;
let cached: Progress = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Progress {
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as Partial<Progress>;
    return {
      done: v.done && typeof v.done === 'object' ? v.done : {},
      quiz: v.quiz && typeof v.quiz === 'object' ? v.quiz : {},
      last: v.last && typeof v.last.ref === 'string' ? v.last : null,
      recent: Array.isArray(v.recent) ? v.recent.filter((r) => typeof r === 'string').slice(0, 8) : [],
    };
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): Progress {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

const getServerSnapshot = () => EMPTY;

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(LOCAL_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(LOCAL_EVENT, onChange);
  };
}

function write(update: (p: Progress) => Progress) {
  const next = update(getSnapshot());
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: keep the change for this page view only.
    cachedRaw = JSON.stringify(next);
    cached = next;
  }
  window.dispatchEvent(new Event(LOCAL_EVENT));
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const noop = () => () => {};
/** False on the server and during hydration, true after: for UI that only makes sense with data. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function setDone(ref: string, done: boolean) {
  write((p) => {
    const next = { ...p.done };
    if (done) next[ref] = Date.now();
    else delete next[ref];
    return { ...p, done: next };
  });
}

export function recordQuiz(ref: string, score: number, total: number) {
  write((p) => {
    const prev = p.quiz[ref];
    if (prev && prev.best >= score && prev.total === total) return p;
    return {
      ...p,
      quiz: { ...p.quiz, [ref]: { best: Math.max(score, prev?.total === total ? prev.best : 0), total } },
    };
  });
}

export function recordVisit(ref: string) {
  write((p) => ({
    ...p,
    last: { ref, at: Date.now() },
    recent: [ref, ...p.recent.filter((r) => r !== ref)].slice(0, 8),
  }));
}

export function countDone(progress: Progress, refs: readonly string[]) {
  return refs.reduce((n, r) => n + (progress.done[r] ? 1 : 0), 0);
}
