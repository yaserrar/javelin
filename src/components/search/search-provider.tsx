'use client';

// Owns the search palette and the global shortcuts: `/` and Cmd/Ctrl+K open it (on the lookup
// pages `/` focuses the page's own search field instead), Esc closes it (Radix).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';

const SearchPalette = dynamic(
  () => import('~/components/search/search-palette').then((m) => m.SearchPalette),
  {
    ssr: false,
  },
);

type Ctx = { openSearch: () => void };
const SearchContext = createContext<Ctx>({ openSearch: () => {} });
export const useSearch = () => useContext(SearchContext);

export function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  // The palette's code and index are loaded the first time it opens, then kept mounted.
  const [mounted, setMounted] = useState(false);

  const openSearch = useCallback(() => {
    setMounted(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMounted(true);
        setOpen((o) => !o);
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        const lookup = document.querySelector<HTMLInputElement>('[data-lookup-input]');
        if (lookup) {
          lookup.focus();
          lookup.select();
        } else openSearch();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openSearch]);

  const value = useMemo(() => ({ openSearch }), [openSearch]);
  return (
    <SearchContext.Provider value={value}>
      {children}
      {mounted ? <SearchPalette open={open} onOpenChange={setOpen} /> : null}
    </SearchContext.Provider>
  );
}
