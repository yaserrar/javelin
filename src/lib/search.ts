// Accent- and case-insensitive matching shared by the search palette and the lookup pages.
// `fold` maps each original character to its folded form and remembers where it came from, so a
// match found in the folded text can be highlighted in the original text.

export type Range = [start: number, end: number];

export type Folded = { text: string; map: number[] };

export function fold(input: string): Folded {
  let text = '';
  const map: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const f = input[i].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (const ch of f) {
      text += ch;
      map.push(i);
    }
  }
  map.push(input.length);
  return { text, map };
}

export const foldText = (s: string) => fold(s).text;

/** Query → distinct folded words, longest first (so "spring" wins over "s" when both match). */
export function terms(query: string): string[] {
  const words = foldText(query)
    .split(/[\s,;:]+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}@#.]+|[^\p{L}\p{N}+#]+$/gu, ''))
    .filter(Boolean);
  return [...new Set(words)].sort((a, b) => b.length - a.length);
}

/** Every occurrence of every term, as merged ranges in the ORIGINAL string. */
export function matchRanges(input: string, words: string[]): Range[] {
  if (!words.length || !input) return [];
  const { text, map } = fold(input);
  const raw: Range[] = [];
  for (const w of words) {
    let i = text.indexOf(w);
    while (i >= 0) {
      raw.push([map[i], map[i + w.length - 1] + 1]);
      i = text.indexOf(w, i + w.length);
    }
  }
  raw.sort((a, b) => a[0] - b[0]);
  const merged: Range[] = [];
  for (const r of raw) {
    const prev = merged[merged.length - 1];
    if (prev && r[0] <= prev[1]) prev[1] = Math.max(prev[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}

/** True when every term appears in at least one of the folded fields. */
export function matchesAll(words: string[], fields: string[]): boolean {
  return words.every((w) => fields.some((f) => f.includes(w)));
}

/** Characters of `word` appear in order in `text` (a forgiving fallback for typos like "sprng"). */
export function subsequence(word: string, text: string): boolean {
  let j = 0;
  for (let i = 0; i < text.length && j < word.length; i++) if (text[i] === word[j]) j++;
  return j === word.length;
}

/**
 * Score of a candidate for a query (0 = no match). Title hits beat body hits, word starts beat
 * mid-word hits, a title that starts with the query beats everything.
 */
export function score(words: string[], title: string, body = ''): number {
  if (!words.length) return 0;
  const t = foldText(title);
  const b = foldText(body);
  let total = 0;
  for (const w of words) {
    const ti = t.indexOf(w);
    if (ti >= 0) {
      const atWordStart = ti === 0 || !/[\p{L}\p{N}]/u.test(t[ti - 1]);
      total += atWordStart ? 12 : 7;
      if (ti === 0) total += 4;
      continue;
    }
    if (b.includes(w)) {
      total += 3;
      continue;
    }
    // Typo tolerance, within one title word only: "sprng" finds "spring", "java" doesn't find
    // "Jakarta validation".
    if (
      w.length >= 4 &&
      t
        .split(/[^\p{L}\p{N}]+/u)
        .some((tw) => tw[0] === w[0] && tw.length <= w.length + 3 && subsequence(w, tw))
    ) {
      total += 1;
      continue;
    }
    return 0;
  }
  if (t === words.join(' ')) total += 10;
  return total;
}

/** A short window of `text` around the first match, with ellipses: for result previews. */
export function excerpt(text: string, words: string[], width = 90): string | null {
  const r = matchRanges(text, words)[0];
  if (!r) return null;
  if (text.length <= width) return text;
  let start = Math.max(0, r[0] - Math.floor((width - (r[1] - r[0])) / 3));
  let end = Math.min(text.length, start + width);
  start = Math.max(0, end - width);
  // Snap to word boundaries.
  if (start > 0) start = text.indexOf(' ', start) + 1 || start;
  if (end < text.length) end = text.lastIndexOf(' ', end) > r[1] ? text.lastIndexOf(' ', end) : end;
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}
