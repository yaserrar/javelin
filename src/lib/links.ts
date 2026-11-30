// Link helpers that don't import the lessons, so client components can use them too.

/** `java/records` or `java/records#compact-constructor` → `/java/records/#compact-constructor`. */
export function refToHref(ref: string): string {
  const [path, hash] = ref.split('#');
  return `/${path.replace(/^\/|\/$/g, '')}/${hash ? `#${hash}` : ''}`;
}

/** Internal href → lesson ref (`/java/records/#x` → `java/records`), or null for other pages. */
export function hrefToRef(href: string): string | null {
  const m = /^\/([a-z]+)\/([a-z0-9-]+)\/?(?:#.*)?$/.exec(href);
  return m ? `${m[1]}/${m[2]}` : null;
}

export const TRACK_IDS = ['java', 'principles', 'spring', 'build'] as const;
const PAGES = new Set(['/', '/interview/', '/glossary/', ...TRACK_IDS.map((t) => `/${t}/`)]);

/** A predicate telling whether an internal href leads to a page that exists in this build. */
export function makeIsLive(liveRefs: Iterable<string>) {
  const live = new Set(liveRefs);
  return (href: string) => {
    const path = href.split('#')[0];
    if (PAGES.has(path)) return true;
    const ref = hrefToRef(href);
    return !!ref && live.has(ref);
  };
}
