// Renders an `Inline` string as React nodes (never as raw HTML). Works in server and client
// components: the caller passes `isLive` (which internal links exist in this build) and, on the
// lookup pages, the search words to highlight.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ExportSquare } from 'iconsax-react';
import { isExternal, parseInline, type InlineNode } from '~/lib/inline';
import { matchRanges } from '~/lib/search';

export type InlineOptions = {
  isLive?: (href: string) => boolean;
  /** Folded search words to wrap in `<mark>`. */
  highlight?: string[];
  /** Render every link as its label only (for text nested in another link). */
  plainLinks?: boolean;
};

export function Marked({ text, words }: { text: string; words?: string[] }): ReactNode {
  if (!words?.length) return text;
  const ranges = matchRanges(text, words);
  if (!ranges.length) return text;
  const out: ReactNode[] = [];
  let last = 0;
  ranges.forEach(([s, e], i) => {
    if (s > last) out.push(text.slice(last, s));
    out.push(<mark key={i}>{text.slice(s, e)}</mark>);
    last = e;
  });
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function render(nodes: InlineNode[], o: InlineOptions, key = ''): ReactNode[] {
  return nodes.map((n, i) => {
    const k = `${key}${i}`;
    switch (n.t) {
      case 'text':
        return o.highlight?.length ? <Marked key={k} text={n.v} words={o.highlight} /> : n.v;
      case 'code':
        return (
          <code key={k} className="inline-code">
            <Marked text={n.v} words={o.highlight} />
          </code>
        );
      case 'strong':
        return (
          <strong key={k} className="text-ink font-semibold">
            {render(n.c, o, `${k}.`)}
          </strong>
        );
      case 'em':
        return <em key={k}>{render(n.c, o, `${k}.`)}</em>;
      case 'link': {
        const children = render(n.c, o, `${k}.`);
        if (o.plainLinks) return <span key={k}>{children}</span>;
        if (isExternal(n.href)) {
          return (
            <a key={k} href={n.href} target="_blank" rel="noopener noreferrer" className="prose-link">
              {children}
              <ExportSquare
                size={13}
                aria-hidden
                className="ml-0.5 inline-block -translate-y-px align-baseline opacity-70"
              />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          );
        }
        if (o.isLive && !o.isLive(n.href)) {
          return (
            <span key={k} className="prose-link is-pending" title="This lesson is in preparation">
              {children}
            </span>
          );
        }
        return (
          <Link key={k} href={n.href} className="prose-link">
            {children}
          </Link>
        );
      }
    }
  });
}

export function Inline({ text, ...options }: { text: string } & InlineOptions) {
  return <>{render(parseInline(text), options)}</>;
}
