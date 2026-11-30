'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowDown2, ArrowRight } from 'iconsax-react';
import { Inline } from '~/components/content/inline';
import {
  FilterChips,
  LookupBar,
  SelectFilter,
  SideIndex,
  scrollToItem,
  useActiveItem,
  useLookup,
} from '~/components/lookup/lookup-kit';
import { makeIsLive } from '~/lib/links';
import { foldText, matchesAll } from '~/lib/search';
import { cn } from '~/lib/utils';
import type { TrackId } from '~/content/schema';

export type InterviewEntry = {
  id: string;
  q: string;
  a: string;
  qText: string;
  aText: string;
  track: TrackId;
  trackShort: string;
  moduleId: string;
  moduleTitle: string;
  lessonTitle: string;
  href: string;
};

export function InterviewBank({
  items,
  codes,
  tracks,
  liveRefs,
}: {
  items: InterviewEntry[];
  /** Pre-rendered (build-time highlighted) code for answers that have some, by item id. */
  codes: Record<string, React.ReactNode>;
  tracks: { id: TrackId; short: string; modules: { id: string; title: string }[] }[];
  liveRefs: string[];
}) {
  const { query, setQuery, words, inputRef } = useLookup();
  const [track, setTrack] = useState<TrackId | 'all'>('all');
  const [mod, setMod] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const [explicit, setExplicit] = useState<Record<string, boolean>>({});
  const isLive = useMemo(() => makeIsLive(liveRefs), [liveRefs]);

  const folded = useMemo(
    () =>
      new Map(
        items.map((i) => [i.id, { q: foldText(i.qText), a: foldText(i.aText), l: foldText(i.lessonTitle) }]),
      ),
    [items],
  );

  const byFilter = useMemo(
    () =>
      items.filter((i) => (track === 'all' || i.track === track) && (mod === 'all' || i.moduleId === mod)),
    [items, track, mod],
  );
  const results = useMemo(() => {
    if (!words.length) return byFilter;
    const inTitle: InterviewEntry[] = [];
    const inBody: InterviewEntry[] = [];
    for (const i of byFilter) {
      const f = folded.get(i.id)!;
      if (matchesAll(words, [f.q])) inTitle.push(i);
      else if (matchesAll(words, [f.q, f.a, f.l])) inBody.push(i);
    }
    return [...inTitle, ...inBody];
  }, [byFilter, words, folded]);

  const ids = useMemo(() => results.map((r) => r.id), [results]);
  const active = useActiveItem(ids);

  const trackOptions = [
    { value: 'all' as const, label: 'All tracks', count: items.length },
    ...tracks
      .map((t) => ({ value: t.id, label: t.short, count: items.filter((i) => i.track === t.id).length }))
      .filter((o) => o.count > 0),
  ];
  const currentTrack = tracks.find((t) => t.id === track);
  const moduleOptions = currentTrack
    ? [
        { value: 'all', label: `All ${currentTrack.short} modules` },
        ...currentTrack.modules
          .filter((m) => items.some((i) => i.track === track && i.moduleId === m.id))
          .map((m) => ({ value: m.id, label: m.title })),
      ]
    : [];

  const isOpen = (i: InterviewEntry) => {
    if (explicit[i.id] !== undefined) return explicit[i.id];
    if (showAll) return true;
    return (
      words.length > 0 &&
      matchesAll(words, [folded.get(i.id)!.a]) &&
      !matchesAll(words, [folded.get(i.id)!.q])
    );
  };

  return (
    <>
      <LookupBar
        query={query}
        setQuery={setQuery}
        inputRef={inputRef}
        label="Search interview questions"
        placeholder="Search questions and answers: bean, proxy, equals…"
        count={results.length}
        total={items.length}
        onEnter={() => scrollToItem(results[0]?.id)}
      >
        <FilterChips
          label="Filter by track"
          options={trackOptions}
          value={track}
          onChange={(v) => {
            setTrack(v);
            setMod('all');
          }}
        />
        {moduleOptions.length > 2 ? (
          <SelectFilter label="Filter by module" value={mod} onChange={setMod} options={moduleOptions} />
        ) : null}
        <button
          type="button"
          aria-pressed={showAll}
          onClick={() => {
            setShowAll((s) => !s);
            setExplicit({});
          }}
          className="text-ink-2 hover:bg-sunken hover:text-ink ml-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm px-2 text-[0.8125rem] font-medium transition-colors"
          data-testid="show-all-answers"
        >
          {showAll ? 'Hide all answers' : 'Show all answers'}
        </button>
      </LookupBar>

      <div className="grid gap-10 pt-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <SideIndex
          label="Questions"
          active={active}
          items={results.map((r) => ({ id: r.id, label: r.qText }))}
        />
        <div className="min-w-0">
          {results.length ? (
            <ol className="divide-rule border-rule divide-y border-b" data-testid="lookup-results">
              {results.map((item) => {
                const open = isOpen(item);
                const panelId = `${item.id}-answer`;
                return (
                  <li
                    key={item.id}
                    id={item.id}
                    className="target:bg-accent-soft/40 scroll-mt-[calc(var(--lookup-bar-h,8rem)+0.5rem)] py-6 first:pt-0"
                    data-item
                  >
                    <p className="text-muted text-xs">
                      <span className="text-ink-2 font-medium">{item.trackShort}</span>
                      <span aria-hidden> · </span>
                      {item.moduleTitle}
                    </p>
                    <h2 className="text-ink mt-1.5 text-[1.1875rem] leading-snug font-semibold">
                      <Inline text={item.q} isLive={isLive} highlight={words} />
                    </h2>
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() => setExplicit((e) => ({ ...e, [item.id]: !open }))}
                        className="text-ink-2 hover:text-ink inline-flex cursor-pointer items-center gap-1.5 text-[0.8125rem] font-medium"
                      >
                        <ArrowDown2
                          size={15}
                          aria-hidden
                          className={cn('transition-transform duration-150', open && 'rotate-180')}
                        />
                        {open ? 'Hide answer' : 'Show answer'}
                      </button>
                      <Link
                        href={item.href}
                        className="group text-muted hover:text-ink inline-flex items-center gap-1 text-[0.8125rem]"
                      >
                        From{' '}
                        <span className="decoration-rule-strong group-hover:decoration-accent underline underline-offset-3">
                          {item.lessonTitle}
                        </span>
                        <ArrowRight
                          size={14}
                          aria-hidden
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </Link>
                    </div>
                    <div id={panelId} hidden={!open} className="mt-4" data-answer>
                      <div className="border-accent-rule text-ink-2 max-w-[70ch] border-l-2 pl-4 text-[1rem] leading-[1.7]">
                        <Inline text={item.a} isLive={isLive} highlight={words} />
                      </div>
                      {codes[item.id] ? <div className="mt-4 max-w-[52rem]">{codes[item.id]}</div> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <EmptyResults query={query} onClear={() => setQuery('')} />
          )}
        </div>
      </div>
    </>
  );
}

export function EmptyResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="border-rule-strong rounded-md border border-dashed px-6 py-14 text-center" role="status">
      <p className="text-ink">
        {query ? (
          <>Nothing matches “{query.trim()}” with these filters.</>
        ) : (
          'Nothing here with these filters yet.'
        )}
      </p>
      {query ? (
        <button
          type="button"
          onClick={onClear}
          className="text-accent mt-3 cursor-pointer text-sm font-medium hover:underline"
        >
          Clear the search
        </button>
      ) : null}
    </div>
  );
}
