// Parser for the inline markup allowed in `Inline` strings (see `src/content/schema.ts`):
//   `code`   **bold**   *italic*   [label](/internal/)   [label](https://external)
// It produces a tiny AST that the React renderer, the search index and the content tests share,
// so the three never disagree about what a string means. Nothing here produces HTML.

export type InlineNode =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong'; c: InlineNode[] }
  | { t: 'em'; c: InlineNode[] }
  | { t: 'link'; href: string; c: InlineNode[] };

// Order matters only when two alternatives start at the same index: code first (its content is
// literal), then links, bold, italic. Italic needs a non-space right after the opening star and
// right before the closing one, so "a * b * c" stays text.
const TOKEN = /`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|\*(?=\S)(.+?)(?<=\S)\*/g;

export function parseInline(src: string): InlineNode[] {
  const out: InlineNode[] = [];
  let last = 0;
  // A fresh regex per call level: the recursion below would otherwise reset `lastIndex`.
  const re = new RegExp(TOKEN.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: 'text', v: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: 'code', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'link', href: m[3], c: parseInline(m[2]) });
    else if (m[4] !== undefined) out.push({ t: 'strong', c: parseInline(m[4]) });
    else if (m[5] !== undefined) out.push({ t: 'em', c: parseInline(m[5]) });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: 'text', v: src.slice(last) });
  return out;
}

/** The text a reader sees, without markup: for search, metadata and aria labels. */
export function inlineToText(src: string): string {
  const walk = (nodes: InlineNode[]): string =>
    nodes.map((n) => (n.t === 'text' || n.t === 'code' ? n.v : walk(n.c))).join('');
  return walk(parseInline(src));
}

/** Every link target in a string, in order. */
export function inlineLinks(src: string): string[] {
  const found: string[] = [];
  const walk = (nodes: InlineNode[]) => {
    for (const n of nodes) {
      if (n.t === 'link') found.push(n.href);
      if ('c' in n) walk(n.c);
    }
  };
  walk(parseInline(src));
  return found;
}

export const isExternal = (href: string) => /^https?:\/\//.test(href);
