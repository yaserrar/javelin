'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight } from 'iconsax-react';
import { Inline, Marked } from '~/components/content/inline';
import { EmptyResults } from '~/components/lookup/interview-bank';
import {
  FilterChips,
  LookupBar,
  SideIndex,
  scrollToItem,
  useActiveItem,
  useLookup,
} from '~/components/lookup/lookup-kit';
import { makeIsLive } from '~/lib/links';
import { foldText, matchesAll } from '~/lib/search';
import type { TrackId } from '~/content/schema';

export type GlossaryEntry = {
  id: string;
  term: string;
  defs: {
    definition: string;
    text: string;
    lessonTitle: string;
    href: string;
    track: TrackId;
    trackShort: string;
  }[];
};

export function GlossaryList({
  items,
  tracks,
  liveRefs,
}: {
  items: GlossaryEntry[];
  tracks: { id: TrackId; short: string }[];
  liveRefs: string[];
}) {
  const { query, setQuery, words, inputRef } = useLookup();
  const [track, setTrack] = useState<TrackId | 'all'>('all');
  const isLive = useMemo(() => makeIsLive(liveRefs), [liveRefs]);

  const results = useMemo(() => {
    const filtered = items.filter((i) => track === 'all' || i.defs.some((d) => d.track === track));
    if (!words.length) return filtered;
    const inTitle: GlossaryEntry[] = [];
    const inBody: GlossaryEntry[] = [];
    for (const i of filtered) {
      const t = foldText(i.term);
      if (matchesAll(words, [t])) inTitle.push(i);
      else if (matchesAll(words, [t, ...i.defs.map((d) => foldText(d.text))])) inBody.push(i);
    }
    return [...inTitle, ...inBody];
  }, [items, track, words]);

  const ids = useMemo(() => results.map((r) => r.id), [results]);
  const active = useActiveItem(ids);
  const trackOptions = [
    { value: 'all' as const, label: 'All tracks', count: items.length },
    ...tracks
      .map((t) => ({
        value: t.id,
        label: t.short,
        count: items.filter((i) => i.defs.some((d) => d.track === t.id)).length,
      }))
      .filter((o) => o.count > 0),
  ];

  return (
    <>
      <LookupBar
        query={query}
        setQuery={setQuery}
        inputRef={inputRef}
        label="Search the glossary"
        placeholder="Search terms and definitions: bean, erasure, JIT…"
        count={results.length}
        total={items.length}
        onEnter={() => scrollToItem(results[0]?.id)}
      >
        <FilterChips label="Filter by track" options={trackOptions} value={track} onChange={setTrack} />
      </LookupBar>

      <div className="grid gap-10 pt-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <SideIndex label="Terms" active={active} items={results.map((r) => ({ id: r.id, label: r.term }))} />
        <div className="min-w-0">
          {results.length ? (
            <dl className="divide-rule border-rule divide-y border-b" data-testid="lookup-results">
              {results.map((item) => (
                <div
                  key={item.id}
                  id={item.id}
                  className="target:bg-accent-soft/40 grid scroll-mt-[calc(var(--lookup-bar-h,8rem)+0.5rem)] gap-x-10 gap-y-2 py-6 first:pt-0 md:grid-cols-[13rem_minmax(0,1fr)]"
                  data-item
                >
                  <dt className="text-ink font-serif text-[1.375rem] leading-tight font-semibold">
                    <Marked text={item.term} words={words} />
                  </dt>
                  <dd className="space-y-4">
                    {item.defs.map((d, i) => (
                      <div key={i}>
                        <p className="text-ink-2 max-w-[64ch] text-[1rem] leading-[1.7]">
                          <Inline text={d.definition} isLive={isLive} highlight={words} />
                        </p>
                        <Link
                          href={d.href}
                          className="group text-muted hover:text-ink mt-1.5 inline-flex items-center gap-1 text-[0.8125rem]"
                        >
                          {d.trackShort} ·{' '}
                          <span className="decoration-rule-strong group-hover:decoration-accent underline underline-offset-3">
                            {d.lessonTitle}
                          </span>
                          <ArrowRight
                            size={14}
                            aria-hidden
                            className="transition-transform group-hover:translate-x-0.5"
                          />
                        </Link>
                      </div>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <EmptyResults query={query} onClear={() => setQuery('')} />
          )}
        </div>
      </div>
    </>
  );
}
