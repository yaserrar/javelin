'use client';

// Building blocks of the "lookup page" pattern (interview bank, glossary): a search bar that stays
// on screen (`/` focuses it, Esc clears it, Enter jumps to the first match), filters, and a
// numbered side list that jumps to an item and follows the one on screen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown2, CloseCircle, SearchNormal1 } from 'iconsax-react';
import { Kbd } from '~/components/ui/kbd';
import { terms } from '~/lib/search';
import { cn } from '~/lib/utils';

export function useLookup() {
  const [query, setQuery] = useState('');
  const words = useMemo(() => terms(query), [query]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Escape clears the search from anywhere on the page (unless an overlay is open).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (inputRef.current?.value) inputRef.current.blur();
      setQuery('');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { query, setQuery, words, inputRef };
}

export function LookupBar({
  query,
  setQuery,
  inputRef,
  placeholder,
  label,
  count,
  total,
  onEnter,
  children,
}: {
  query: string;
  setQuery: (q: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  placeholder: string;
  label: string;
  count: number;
  total: number;
  onEnter: () => void;
  children?: React.ReactNode;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  // Publish the bar's height so the side list and scroll targets sit right under it.
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--lookup-bar-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={barRef}
      className="border-rule bg-paper sticky top-14 z-30 -mx-4 border-b px-4 py-3 sm:-mx-8 sm:px-8"
      data-testid="lookup-bar"
    >
      <div className="flex items-center gap-3">
        <label className="border-rule-strong bg-raised focus-within:border-ink/50 relative flex h-11 min-w-0 flex-1 items-center rounded-md border transition-colors">
          <span className="sr-only">{label}</span>
          <SearchNormal1 size={18} aria-hidden className="text-muted pointer-events-none absolute left-3.5" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onEnter();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setQuery('');
                e.currentTarget.blur();
              }
            }}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            data-lookup-input
            className="text-ink placeholder:text-muted h-full w-full min-w-0 bg-transparent pr-20 pl-10 text-[0.9688rem] outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="text-muted hover:text-ink absolute right-2 inline-flex size-8 cursor-pointer items-center justify-center rounded-sm"
            >
              <CloseCircle size={18} aria-hidden />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-3 hidden sm:block" aria-hidden>
              <Kbd>/</Kbd>
            </span>
          )}
        </label>
        <p
          className="text-muted num hidden shrink-0 text-sm sm:block"
          aria-live="polite"
          data-testid="lookup-count"
        >
          {count === total ? `${total} ${total === 1 ? 'item' : 'items'}` : `${count} of ${total}`}
        </p>
      </div>
      {children ? <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T | 'all'; label: string; count: number }[];
  value: T | 'all';
  onChange: (v: T | 'all') => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] transition-colors',
              on
                ? 'border-ink bg-ink text-paper'
                : 'border-rule-strong text-ink-2 hover:border-ink/40 hover:text-ink',
            )}
          >
            {o.label}
            <span className={cn('num text-xs', on ? 'text-paper/75' : 'text-muted')}>{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SelectFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="relative inline-flex h-8 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border-rule-strong bg-paper text-ink-2 hover:border-ink/40 focus-visible:outline-accent h-8 max-w-[16rem] cursor-pointer appearance-none truncate rounded-full border pr-8 pl-3 text-[0.8125rem] transition-colors focus-visible:outline-2"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ArrowDown2 size={14} aria-hidden className="text-muted pointer-events-none absolute right-3" />
    </label>
  );
}

/** Which item (by id) is at the top of the reading area. */
export function useActiveItem(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const top =
        56 +
        (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lookup-bar-h')) || 0) +
        48;
      let current: string | null = ids[0] ?? null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top - top <= 0) current = id;
        else break;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ids]);
  return active;
}

export function SideIndex({
  items,
  active,
  label,
}: {
  items: { id: string; label: React.ReactNode }[];
  active: string | null;
  label: string;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  // Keep the active entry visible inside the (scrollable) side list.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    const box = listRef.current?.parentElement;
    if (!el || !box) return;
    const e = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (e.top < b.top || e.bottom > b.bottom) box.scrollTop += e.top - b.top - b.height / 3;
  }, [active]);

  return (
    <nav aria-label={label} className="hidden lg:block" data-testid="side-index">
      <div className="sticky top-[calc(var(--header-h)+var(--lookup-bar-h,8rem)+1.5rem)] max-h-[calc(100dvh-var(--header-h)-var(--lookup-bar-h,8rem)-3rem)] [scrollbar-width:thin] overflow-y-auto pr-2">
        <ol ref={listRef} className="space-y-px text-[0.8125rem] leading-snug">
          {items.map((item, i) => {
            const on = item.id === active;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={on ? 'true' : undefined}
                  className={cn(
                    'grid grid-cols-[1.75rem_1fr] rounded-sm px-2 py-1.5 transition-colors',
                    on ? 'bg-sunken text-ink' : 'text-muted hover:bg-sunken/60 hover:text-ink-2',
                  )}
                >
                  <span className={cn('num font-mono text-[0.6875rem]', on ? 'text-accent' : 'text-muted')}>
                    {i + 1}
                  </span>
                  <span className="line-clamp-2">{item.label}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

export function scrollToItem(id: string | undefined) {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}
