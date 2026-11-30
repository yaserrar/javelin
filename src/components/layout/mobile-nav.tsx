'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { HambergerMenu, Home2, MessageQuestion, TextBlock } from 'iconsax-react';
import { Dialog, DialogDescription, DialogTitle, DialogTrigger, SheetContent } from '~/components/ui/dialog';
import { Sidebar } from '~/components/layout/sidebar';
import { Wordmark } from '~/components/layout/logo';
import type { NavTrack } from '~/lib/content';
import { cn } from '~/lib/utils';

/** The course navigation in a drawer, below the desktop breakpoint. */
export function MobileNav({ nav }: { nav: NavTrack[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);
  const quick = [
    { href: '/', label: 'Home', Icon: Home2 },
    { href: '/interview/', label: 'Interview questions', Icon: MessageQuestion },
    { href: '/glossary/', label: 'Glossary', Icon: TextBlock },
  ];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="text-ink-2 hover:bg-sunken hover:text-ink -ml-1.5 inline-flex size-9 items-center justify-center rounded-sm transition-colors lg:hidden"
        aria-label="Open navigation"
        data-testid="nav-open"
      >
        <HambergerMenu size={20} aria-hidden />
      </DialogTrigger>
      <SheetContent closeLabel="Close navigation" data-testid="nav-drawer">
        <div className="border-rule flex h-14 shrink-0 items-center border-b px-5">
          <DialogTitle asChild>
            <Link href="/" onClick={close} aria-label="Javelin, home">
              <Wordmark />
            </Link>
          </DialogTitle>
          <DialogDescription className="sr-only">Tracks, modules and lessons</DialogDescription>
        </div>
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-10"
          data-sidebar-scroll
        >
          <ul className="border-rule mb-6 space-y-px border-b pb-4 text-[0.875rem]">
            {quick.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={close}
                  aria-current={pathname === href ? 'page' : undefined}
                  className={cn(
                    'hover:bg-sunken flex items-center gap-2.5 rounded-sm px-2 py-1.5 transition-colors',
                    pathname === href ? 'text-ink font-medium' : 'text-ink-2',
                  )}
                >
                  <Icon size={17} aria-hidden className="text-muted" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <Sidebar nav={nav} onNavigate={close} />
        </div>
      </SheetContent>
    </Dialog>
  );
}
