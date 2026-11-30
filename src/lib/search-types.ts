import type { TrackId } from '~/content/schema';

export type SearchKind = 'lesson' | 'section' | 'question' | 'term';

/** One entry of `/search-index.json` (short keys: the file is fetched by the palette). */
export type SearchItem = {
  k: SearchKind;
  /** Title (plain text). */
  t: string;
  /** Context line: track · module, or the lesson title. */
  s: string;
  /** URL, possibly with an anchor. */
  u: string;
  /** Extra text that can match (lesson summary, glossary definition). */
  b?: string;
  /** Lesson ref. */
  r: string;
  tr: TrackId;
};

export type SearchIndex = { v: 1; items: SearchItem[] };
