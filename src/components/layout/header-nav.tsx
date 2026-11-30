'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '~/lib/utils';

type Item = { href: string; label: string };

/** Track and lookup links in the header, with an accent rule under the active one. */
export function HeaderNav({ tracks, extra }: { tracks: Item[]; extra: Item[] }) {
  const pathname = usePathname() ?? '/';
  const link = (item: Item) => {
    const active =
      pathname === item.href || pathname.startsWith(item.href) || pathname === item.href.replace(/\/$/, '');
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'relative flex h-14 items-center px-2.5 text-sm transition-colors after:absolute after:inset-x-2.5 after:bottom-[-1px] after:h-0.5 after:rounded-full',
            active ? 'text-ink after:bg-accent' : 'text-ink-2 hover:text-ink hover:after:bg-rule-strong',
          )}
        >
          {item.label}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center">
        {tracks.map(link)}
        <li aria-hidden className="bg-rule-strong mx-2 h-4 w-px" />
        {extra.map(link)}
      </ul>
    </nav>
  );
}
