import type { Page } from '@playwright/test';

export type SpokenUtterance = { text: string; rate: number; voice: string | null };

/**
 * Replaces the Web Speech API with a recorder: every `speak()` is logged, `start` fires at once
 * and `end` after `delay` ms (or never, with `auto: false`, until `__speech.finish()`).
 */
export async function installSpeechStub(page: Page, opts: { auto?: boolean; delay?: number } = {}) {
  await page.addInitScript(
    ({ auto, delay }) => {
      type U = EventTarget & {
        text: string;
        rate: number;
        voice: { name: string } | null;
        [k: string]: unknown;
      };
      const log: { text: string; rate: number; voice: string | null }[] = [];
      const cfg = { auto, delay };
      let current: U | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const fire = (u: U, type: string, extra: Record<string, unknown> = {}) => {
        const e = Object.assign(new Event(type), extra);
        u.dispatchEvent(e);
        const handler = u[`on${type}`];
        if (typeof handler === 'function') handler.call(u, e);
      };
      class Utterance extends EventTarget {
        text: string;
        rate = 1;
        pitch = 1;
        volume = 1;
        lang = '';
        voice: { name: string } | null = null;
        onstart = null;
        onend = null;
        onerror = null;
        constructor(text: string) {
          super();
          this.text = text;
        }
      }
      const voices = [
        { name: 'Alex', lang: 'en-US', voiceURI: 'alex', default: true, localService: true },
        { name: 'Amélie', lang: 'fr-CA', voiceURI: 'amelie', default: false, localService: true },
        { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'g-uk', default: false, localService: false },
        { name: 'Ava (Premium)', lang: 'en-US', voiceURI: 'ava-premium', default: false, localService: true },
      ];
      const synth = Object.assign(new EventTarget(), {
        speaking: false,
        paused: false,
        pending: false,
        getVoices: () => voices,
        speak(u: U) {
          log.push({ text: u.text, rate: u.rate, voice: u.voice ? u.voice.name : null });
          current = u;
          synth.speaking = true;
          setTimeout(() => {
            if (current !== u) return;
            fire(u, 'start');
            schedule(u);
          }, 5);
        },
        cancel() {
          const u = current;
          current = null;
          clearTimeout(timer);
          synth.speaking = false;
          synth.paused = false;
          if (u) fire(u, 'error', { error: 'interrupted' });
        },
        pause() {
          synth.paused = true;
          clearTimeout(timer);
        },
        resume() {
          synth.paused = false;
          if (current) schedule(current);
        },
      });
      function schedule(u: U) {
        clearTimeout(timer);
        if (!cfg.auto) return;
        timer = setTimeout(() => {
          if (current !== u || synth.paused) return;
          current = null;
          synth.speaking = false;
          fire(u, 'end');
        }, cfg.delay);
      }
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
      Object.assign(window, {
        __speech: {
          log,
          cfg,
          get current() {
            return current ? current.text : null;
          },
          get paused() {
            return synth.paused;
          },
          finish() {
            const u = current;
            if (!u) return;
            current = null;
            synth.speaking = false;
            fire(u, 'end');
          },
        },
      });
    },
    { auto: opts.auto ?? true, delay: opts.delay ?? 30 },
  );
}

export async function spoken(page: Page): Promise<SpokenUtterance[]> {
  return page.evaluate(() => (window as unknown as { __speech: { log: SpokenUtterance[] } }).__speech.log);
}

export async function currentText(page: Page): Promise<string | null> {
  return page.evaluate(() => (window as unknown as { __speech: { current: string | null } }).__speech.current);
}

/** Selects the whole content of the element matching `selector` (nth match). */
export async function selectContents(page: Page, selector: string, nth = 0) {
  await page.evaluate(
    ({ selector, nth }) => {
      const el = document.querySelectorAll(selector)[nth];
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
    },
    { selector, nth },
  );
}
