'use client';

// Read aloud with the browser's Web Speech API: one utterance per sentence (natural pauses, and no
// Chrome cut-off on long utterances), the sentence being spoken highlighted with the CSS Custom
// Highlight API, one reading at a time. State lives in a tiny external store for the UI.
import { useSyncExternalStore } from 'react';
import type { Sentence } from '~/lib/listen-dom';

export type ListenStatus = 'idle' | 'playing' | 'paused';
export type VoiceOption = { uri: string; name: string; lang: string };
export type ListenState = {
  status: ListenStatus;
  /** What is being read, e.g. `lesson`, `section:why-records`, `selection`. */
  source: string | null;
  title: string;
  subtitle: string;
  index: number;
  total: number;
  rate: number;
  voiceURI: string | null;
  voices: VoiceOption[];
};

export const RATES = [0.8, 1, 1.25, 1.5, 1.75] as const;
const PREFS_KEY = 'javelin:listen:v1';
const HIGHLIGHT = 'listen-sentence';

const IDLE: Omit<ListenState, 'rate' | 'voiceURI' | 'voices'> = {
  status: 'idle',
  source: null,
  title: '',
  subtitle: '',
  index: 0,
  total: 0,
};

let state: ListenState = { ...IDLE, rate: 1, voiceURI: null, voices: [] };
let queue: Sentence[] = [];
let token = 0;
let current: SpeechSynthesisUtterance | null = null; // kept referenced: Chrome may GC it and drop `end`
let following = true;
let initialised = false;
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<ListenState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

// ---------------------------------------------------------------------------------------------
// Voices and preferences

function readPrefs(): { rate?: number; voice?: string } {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    return typeof v === 'object' && v ? v : {};
  } catch {
    return {};
  }
}

function writePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ rate: state.rate, voice: state.voiceURI }));
  } catch {
    // Storage unavailable: the choice lasts for this page view.
  }
}

/** English voices, best first: macOS Premium/Enhanced, then Google, then the rest. */
export function rankVoices(voices: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI' | 'default'>[]) {
  const score = (v: (typeof voices)[number]) =>
    (/premium/i.test(v.name) ? 40 : /enhanced/i.test(v.name) ? 30 : /google/i.test(v.name) ? 20 : 0) +
    (/^en[-_](US|GB)/i.test(v.lang) ? 2 : 0) +
    (v.default ? 1 : 0);
  return voices
    .filter((v) => /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
    .map((v) => ({ uri: v.voiceURI, name: v.name, lang: v.lang }));
}

function loadVoices() {
  const voices = rankVoices(window.speechSynthesis.getVoices());
  const prefs = readPrefs();
  const keep = [state.voiceURI, prefs.voice].find((u) => u && voices.some((v) => v.uri === u));
  set({ voices, voiceURI: keep ?? voices[0]?.uri ?? null });
}

function voiceFor(uri: string | null): SpeechSynthesisVoice | null {
  if (!uri) return null;
  return window.speechSynthesis.getVoices().find((v) => v.voiceURI === uri) ?? null;
}

/** Called once on the client: voices (which load late in Chrome) and saved preferences. */
export function initListen() {
  if (initialised || !isSpeechSupported()) return;
  initialised = true;
  const prefs = readPrefs();
  if (typeof prefs.rate === 'number' && (RATES as readonly number[]).includes(prefs.rate)) set({ rate: prefs.rate });
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
  for (const ev of ['wheel', 'touchmove'] as const) window.addEventListener(ev, onUserScroll, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) onUserScroll();
  });
}

// ---------------------------------------------------------------------------------------------
// Highlight and following the reading

function setHighlight(range: Range | null) {
  const registry = (globalThis.CSS as unknown as { highlights?: Map<string, unknown> } | undefined)?.highlights;
  const HighlightCtor = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!registry || !HighlightCtor) return;
  if (range) registry.set(HIGHLIGHT, new HighlightCtor(range));
  else registry.delete(HIGHLIGHT);
}

function onUserScroll() {
  if (state.status !== 'idle') following = false;
}

function visibleBounds() {
  const header = 56 + 12;
  const player = document.querySelector<HTMLElement>('[data-listen-player]')?.offsetHeight ?? 0;
  return { top: header, bottom: window.innerHeight - player - 24 };
}

function follow(range: Range | null) {
  if (!range) return;
  const rect = range.getBoundingClientRect();
  if (!rect.height && !rect.width) return;
  const { top, bottom } = visibleBounds();
  const inView = rect.top >= top && rect.bottom <= bottom;
  if (!following) {
    // The reader scrolled away: follow again only once the reading comes back into view.
    if (inView) following = true;
    return;
  }
  if (inView) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: window.scrollY + rect.top - window.innerHeight * 0.3, behavior: reduce ? 'auto' : 'smooth' });
}

// ---------------------------------------------------------------------------------------------
// Speaking

function speakAt(i: number) {
  const synth = window.speechSynthesis;
  const sentence = queue[i];
  if (!sentence) {
    stop();
    return;
  }
  const my = ++token;
  synth.cancel();
  // A paused engine would queue the new utterance without speaking it.
  if (synth.paused) synth.resume();
  const u = new SpeechSynthesisUtterance(sentence.text);
  const voice = voiceFor(state.voiceURI);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-US';
  u.rate = state.rate;
  u.onstart = () => {
    if (my === token) setHighlight(sentence.range);
  };
  u.onend = () => {
    if (my !== token || state.status !== 'playing') return;
    speakAt(i + 1);
  };
  u.onerror = (e) => {
    if (my !== token) return;
    if (e.error === 'interrupted' || e.error === 'canceled') return;
    if (state.status === 'playing') speakAt(i + 1);
  };
  current = u;
  set({ status: 'playing', index: i });
  setHighlight(sentence.range);
  follow(sentence.range);
  synth.speak(u);
}

export type ListenRequest = { source: string; title: string; subtitle?: string; sentences: Sentence[] };

export function startReading({ source, title, subtitle = '', sentences }: ListenRequest) {
  if (!isSpeechSupported() || !sentences.length) return;
  initListen();
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && !active.closest('[data-listen-player]')) opener = active;
  queue = sentences;
  following = true;
  set({ source, title, subtitle, total: sentences.length, index: 0 });
  speakAt(0);
}

export function pause() {
  if (state.status !== 'playing') return;
  window.speechSynthesis.pause();
  set({ status: 'paused' });
}

export function resume() {
  if (state.status !== 'paused') return;
  const synth = window.speechSynthesis;
  const my = token;
  following = true;
  set({ status: 'playing' });
  synth.resume();
  // Some engines (Chrome with network voices, some Safari versions) never resume: restart the
  // sentence instead.
  window.setTimeout(() => {
    if (my === token && state.status === 'playing' && (synth.paused || !synth.speaking)) speakAt(state.index);
  }, 350);
}

export function togglePlay() {
  if (state.status === 'playing') pause();
  else if (state.status === 'paused') resume();
}

export function next() {
  if (state.status === 'idle') return;
  following = true;
  speakAt(Math.min(state.index + 1, state.total - 1));
}

export function previous() {
  if (state.status === 'idle') return;
  following = true;
  speakAt(Math.max(state.index - 1, 0));
}

export function stop() {
  token++;
  current = null;
  queue = [];
  if (isSpeechSupported()) window.speechSynthesis.cancel();
  setHighlight(null);
  if (state.status !== 'idle') set({ ...IDLE });
}

export function setRate(rate: number) {
  set({ rate });
  writePrefs();
  if (state.status === 'playing') speakAt(state.index);
}

export function setVoice(uri: string) {
  set({ voiceURI: uri });
  writePrefs();
  if (state.status === 'playing') speakAt(state.index);
}

// ---------------------------------------------------------------------------------------------
// React bindings

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const serverState: ListenState = { ...IDLE, rate: 1, voiceURI: null, voices: [] };

export function useListen(): ListenState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

const noop = () => () => {};
/** False on the server and during hydration; afterwards, whether the browser can speak. */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(noop, isSpeechSupported, () => false);
}

/** After the player closes: back to the button that started the reading, or to the lesson. */
export function restoreFocus() {
  const target = opener?.isConnected ? opener : document.querySelector<HTMLElement>('main h1');
  if (target && !opener?.isConnected) target.tabIndex = -1;
  target?.focus({ preventScroll: true });
}

/** For debugging and tests: the utterance currently queued in the engine. */
export function currentUtterance() {
  return current;
}
