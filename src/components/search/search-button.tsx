'use client';

import { useSyncExternalStore } from 'react';
import { SearchNormal1 } from 'iconsax-react';
import { useSearch } from '~/components/search/search-provider';
import { Kbd } from '~/components/ui/kbd';

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const noop = () => () => {};

export function SearchButton() {
  const { openSearch } = useSearch();
  const mac = useSyncExternalStore(noop, isMac, () => true);
  return (
    <>
      <button
        type="button"
        onClick={openSearch}
        data-testid="search-button"
        className="border-rule-strong bg-raised text-muted hover:border-ink/30 hover:text-ink-2 hidden h-9 w-full max-w-[15rem] cursor-pointer items-center gap-2 rounded-md border pr-1.5 pl-3 text-left text-sm transition-colors md:flex"
      >
        <SearchNormal1 size={16} aria-hidden className="shrink-0" />
        <span className="flex-1 truncate">Search</span>
        <span className="flex items-center gap-1" aria-hidden>
          <Kbd>/</Kbd>
          <Kbd className="px-1.5">{mac ? '⌘K' : 'Ctrl K'}</Kbd>
        </span>
        <span className="sr-only">(press / or {mac ? 'Command' : 'Control'} K)</span>
      </button>
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search"
        className="text-ink-2 hover:bg-sunken hover:text-ink inline-flex size-9 items-center justify-center rounded-sm transition-colors md:hidden"
      >
        <SearchNormal1 size={19} aria-hidden />
      </button>
    </>
  );
}
