import Link from 'next/link';
import { HeaderNav } from '~/components/layout/header-nav';
import { Wordmark } from '~/components/layout/logo';
import { MobileNav } from '~/components/layout/mobile-nav';
import { ProgressBadge } from '~/components/layout/progress-badge';
import { ThemeToggle } from '~/components/layout/theme-toggle';
import { SearchButton } from '~/components/search/search-button';
import { allEntries, navTree, tracks } from '~/lib/content';

export function SiteHeader() {
  return (
    <header className="border-rule bg-paper sticky top-0 z-40 border-b">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 sm:px-6">
        <MobileNav nav={navTree} />
        <Link href="/" className="shrink-0 rounded-sm" aria-label="Javelin, home">
          <Wordmark />
        </Link>
        <div className="ml-4 hidden lg:block">
          <HeaderNav
            tracks={tracks.map((t) => ({ href: t.href, label: t.short }))}
            extra={[
              { href: '/interview/', label: 'Interview' },
              { href: '/glossary/', label: 'Glossary' },
            ]}
          />
        </div>
        <div className="ml-auto flex flex-1 items-center justify-end gap-1 sm:gap-2">
          <SearchButton />
          <ProgressBadge refs={allEntries.map((e) => e.ref)} />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
