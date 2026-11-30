// Turning lesson text into something a speech engine reads naturally. Pure functions (no DOM), so
// they are unit-tested. The rules are deliberately conservative: they only rewrite notation that a
// voice would otherwise read badly or spell out symbol by symbol.

export type SentenceSpan = { text: string; start: number; end: number };

/** Abbreviations after which a sentence segmenter may wrongly break. */
const ABBREVIATIONS = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|approx|incl|Mr|Mrs|Dr|No)\.\s*$/i;

/**
 * Splits text into sentences with their offsets in `text`. Uses `Intl.Segmenter` when available,
 * a punctuation-based fallback otherwise, and glues back breaks after common abbreviations.
 */
export function splitSentences(text: string, locale = 'en'): SentenceSpan[] {
  const raw: SentenceSpan[] = [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(locale, { granularity: 'sentence' });
    for (const s of seg.segment(text)) raw.push({ text: s.segment, start: s.index, end: s.index + s.segment.length });
  } else {
    const re = /[^.!?]+(?:[.!?]+["')\]]*\s*|$)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && m[0]) raw.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  const merged: SentenceSpan[] = [];
  for (const s of raw) {
    const prev = merged[merged.length - 1];
    if (prev && ABBREVIATIONS.test(prev.text)) {
      prev.text += s.text;
      prev.end = s.end;
    } else merged.push({ ...s });
  }
  // Trim each sentence and its offsets; drop the empty ones.
  return merged
    .map((s) => {
      const lead = s.text.length - s.text.trimStart().length;
      const trimmed = s.text.trim();
      return { text: trimmed, start: s.start + lead, end: s.start + lead + trimmed.length };
    })
    .filter((s) => /[\p{L}\p{N}]/u.test(s.text));
}

function joinList(items: string[]): string {
  const parts = items.map((s) => s.trim()).filter(Boolean);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** Text as it should be spoken. */
export function cleanForSpeech(input: string): string {
  let s = ` ${input} `;

  // URLs are noise when spoken.
  s = s.replace(/\bhttps?:\/\/[^\s)]+/g, ' ');

  // Abbreviations.
  s = s.replace(/\be\.g\.(?=[\s,:;)]|$)/gi, 'for example');
  s = s.replace(/\bi\.e\.(?=[\s,:;)]|$)/gi, 'that is');

  // Generics, innermost first: `Map<String, List<Integer>>` → "Map of String and List of Integer".
  s = s.replace(/<>/g, '');
  for (let i = 0; i < 4; i++) {
    // A capitalised type right before `<`, and arguments that only look like type names.
    const next = s.replace(/\b([A-Z][\p{L}\p{N}_$.]*)<([^<>]+)>/gu, (_m, type: string, args: string) => {
      if (!/^[\p{L}\p{N}_$.?,\s[\]]+$/u.test(args)) return _m; // a comparison, not type arguments
      return `${type} of ${joinList(args.split(','))}`;
    });
    if (next === s) break;
    s = next;
  }

  // Annotations and decorators: `@Transactional` → "Transactional" (but not emails).
  s = s.replace(/(^|[\s(["'`,])@([A-Za-z_][\w.]*)/g, '$1$2');

  // Calls: `getName()` → "getName", `List.of()` → "List.of".
  s = s.replace(/([\p{L}\p{N}_$])\(\)/gu, '$1');

  // Operators that voices spell out or skip.
  s = s.replace(/\s*===\s*/g, ' triple equals ');
  s = s.replace(/\s*!==\s*/g, ' not triple equals ');
  s = s.replace(/\s*==\s*/g, ' double equals ');
  s = s.replace(/\s*!=\s*/g, ' not equals ');
  s = s.replace(/\s*->\s*/g, ' arrow ');
  s = s.replace(/\s*=>\s*/g, ' arrow ');
  s = s.replace(/\s*::\s*/g, ' method reference ');
  s = s.replace(/\s*&&\s*/g, ' and ');
  s = s.replace(/\s*\|\|\s*/g, ' or ');

  // Markup that may survive in text, and layout separators.
  s = s.replace(/[`*]/g, '');
  s = s.replace(/\s+·\s+/g, ', ');
  s = s.replace(/…/g, '...');

  return s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
}
