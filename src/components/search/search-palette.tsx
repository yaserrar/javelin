'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Dialog as D } from 'radix-ui';
import { ArrowRight, Book1, Clock, Hashtag, MessageQuestion, SearchNormal1, TextBlock } from 'iconsax-react';
import { Marked } from '~/components/content/inline';
import { Kbd } from '~/components/ui/kbd';
import { useProgress } from '~/lib/progress';
import { excerpt, foldText, matchesAll, score, terms } from '~/lib/search';
import type { SearchIndex, SearchItem, SearchKind } from '~/lib/search-types';
import { cn } from '~/lib/utils';

const GROUPS: { kind: SearchKind; label: string; max: number; Icon: typeof Book1 }[] = [
  { kind: 'lesson', label: 'Lessons', max: 6, Icon: Book1 },
  { kind: 'section', label: 'Sections', max: 6, Icon: Hashtag },
  { kind: 'question', label: 'Interview questions', max: 5, Icon: MessageQuestion },
  { kind: 'term', label: 'Glossary', max: 5, Icon: TextBlock },
];
const ICON = Object.fromEntries(GROUPS.map((g) => [g.kind, g.Icon])) as Record<SearchKind, typeof Book1>;

let indexPromise: Promise<SearchItem[]> | null = null;
function loadIndex() {
  indexPromise ??= fetch('/search-index.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SearchIndex>;
    })
    .then((d) => d.items)
    .catch((e) => {
      indexPromise = null;
      throw e;
    });
  return indexPromise;
}

type Group = { key: string; label: string; items: SearchItem[] };

export function SearchPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const progress = useProgress();
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open || items) return;
    let live = true;
    loadIndex().then(
      (d) => live && setItems(d),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [open, items]);

  const words = useMemo(() => terms(query), [query]);

  const groups: Group[] = useMemo(() => {
    if (!items) return [];
    if (!words.length) {
      const lessons = items.filter((i) => i.k === 'lesson');
      const recent = progress.recent
        .map((ref) => lessons.find((l) => l.r === ref))
        .filter((x): x is SearchItem => !!x)
        .slice(0, 6);
      if (recent.length) return [{ key: 'recent', label: 'Recent lessons', items: recent }];
      const firsts = ['java', 'principles', 'spring', 'build']
        .map((t) => lessons.find((l) => l.tr === t))
        .filter((x): x is SearchItem => !!x);
      return [{ key: 'start', label: 'Start here', items: firsts }];
    }
    return GROUPS.map((g) => {
      const scored = items
        .filter((i) => i.k === g.kind)
        .map((i) => ({ i, s: score(words, i.t, i.b) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, g.max)
        .map((x) => x.i);
      return { key: g.kind, label: g.label, items: scored };
    }).filter((g) => g.items.length);
  }, [items, words, progress.recent]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const starts = useMemo(() => {
    const out: number[] = [];
    groups.reduce((acc, g) => (out.push(acc), acc + g.items.length), 0);
    return out;
  }, [groups]);
  const activeIndex = Math.min(active, Math.max(flat.length - 1, 0));
  const optionId = (i: number) => `${listId}-opt-${i}`;

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  function go(item: SearchItem | undefined) {
    if (!item) return;
    onOpenChange(false);
    router.push(item.u);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      setActive(flat.length ? (activeIndex + 1) % flat.length : 0);
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      setActive(flat.length ? (activeIndex - 1 + flat.length) % flat.length : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(flat[activeIndex]);
    }
  }

  return (
    <D.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setQuery('');
          setActive(0);
        }
      }}
    >
      <D.Portal>
        <D.Overlay className="bg-overlay data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50" />
        <D.Content
          aria-describedby={undefined}
          data-testid="search-palette"
          className="border-rule-strong bg-raised shadow-pop data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.98] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] fixed top-[max(1rem,10vh)] left-1/2 z-50 flex max-h-[min(38rem,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-[40rem] -translate-x-1/2 flex-col overflow-hidden rounded-lg border outline-none"
        >
          <D.Title className="sr-only">Search the course</D.Title>
          <div className="border-rule flex items-center gap-3 border-b px-4">
            <SearchNormal1 size={19} aria-hidden className="text-muted shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search lessons, sections, questions, terms"
              aria-label="Search the course"
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={flat.length ? optionId(activeIndex) : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="text-ink placeholder:text-muted h-14 min-w-0 flex-1 bg-transparent text-base outline-none"
              data-testid="search-input"
            />
            <D.Close className="shrink-0 cursor-pointer">
              <Kbd>Esc</Kbd>
              <span className="sr-only"> to close the search</span>
            </D.Close>
          </div>

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Results"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
          >
            {failed ? (
              <p className="text-muted px-3 py-8 text-center text-sm">
                The search index couldn&apos;t be loaded. Check your connection and try again.
              </p>
            ) : !items ? (
              <p className="text-muted px-3 py-8 text-center text-sm" role="status">
                Loading the index…
              </p>
            ) : !flat.length ? (
              <div className="px-3 py-10 text-center" role="status">
                <p className="text-ink text-[0.9375rem]">Nothing matches “{query.trim()}”.</p>
                <p className="text-muted mt-1 text-sm">
                  Try a shorter word, or a Java or Spring name like “record” or “bean”.
                </p>
              </div>
            ) : (
              groups.map((g, gi) => (
                <div
                  key={g.key}
                  role="group"
                  aria-labelledby={`${listId}-${g.key}`}
                  className="mb-1 last:mb-0"
                >
                  <div
                    id={`${listId}-${g.key}`}
                    className="text-muted flex items-center gap-1.5 px-3 pt-2.5 pb-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
                  >
                    {g.key === 'recent' ? <Clock size={13} aria-hidden /> : null}
                    {g.label}
                  </div>
                  {g.items.map((item, j) => {
                    const i = starts[gi] + j;
                    const Icon = ICON[item.k];
                    const selected = i === activeIndex;
                    return (
                      <div
                        key={`${item.k}:${item.u}`}
                        id={optionId(i)}
                        role="option"
                        aria-selected={selected}
                        data-index={i}
                        onMouseMove={() => active !== i && setActive(i)}
                        onClick={() => go(item)}
                        className={cn(
                          'relative flex cursor-pointer items-start gap-3 rounded-md px-3 py-2.5',
                          selected && 'bg-sunken',
                        )}
                      >
                        {selected ? (
                          <span
                            aria-hidden
                            className="bg-accent absolute inset-y-2 left-0 w-0.5 rounded-full"
                          />
                        ) : null}
                        <Icon
                          size={18}
                          aria-hidden
                          className={cn('mt-0.5 shrink-0', selected ? 'text-accent' : 'text-muted')}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-ink truncate text-[0.9375rem]">
                            <Marked text={item.t} words={words} />
                          </div>
                          {(() => {
                            const ex =
                              words.length && item.b && !matchesAll(words, [foldText(item.t)])
                                ? excerpt(item.b, words, 110)
                                : null;
                            return ex ? (
                              <div className="text-ink-2 line-clamp-2 text-[0.8125rem] leading-snug">
                                <Marked text={ex} words={words} />
                              </div>
                            ) : null;
                          })()}
                          <div className="text-muted truncate text-[0.8125rem]">{item.s}</div>
                        </div>
                        {selected ? (
                          <ArrowRight size={16} aria-hidden className="text-muted mt-1 shrink-0" />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="border-rule bg-paper text-muted hidden items-center gap-4 border-t px-4 py-2.5 text-xs sm:flex">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to move
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>↵</Kbd> to open
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Esc</Kbd> to close
            </span>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
