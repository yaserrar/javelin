'use client';

// Course navigation: tracks › modules › lessons. Modules collapse; the one holding the current
// lesson opens by itself and the current lesson is scrolled into view. Done lessons get a tick,
// lessons still being written are listed but not linked.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown2, TickCircle } from 'iconsax-react';
import type { NavTrack } from '~/lib/content';
import { countDone, useProgress } from '~/lib/progress';
import { cn } from '~/lib/utils';

const strip = (p: string) => (p.length > 1 ? p.replace(/\/$/, '') : p);

export function Sidebar({ nav, onNavigate }: { nav: NavTrack[]; onNavigate?: () => void }) {
  const pathname = strip(usePathname() ?? '/');
  const progress = useProgress();
  const rootRef = useRef<HTMLElement>(null);

  const currentModule = nav
    .flatMap((t) => t.modules.map((m) => ({ key: `${t.id}/${m.id}`, m })))
    .find(({ m }) => m.lessons.some((l) => strip(l.href) === pathname))?.key;

  const [open, setOpen] = useState<Set<string>>(() => new Set(currentModule ? [currentModule] : []));
  // Opening the module of a lesson reached by prev/next or search, without closing the others.
  const [seenModule, setSeenModule] = useState(currentModule);
  if (currentModule !== seenModule) {
    setSeenModule(currentModule);
    if (currentModule && !open.has(currentModule)) setOpen(new Set(open).add(currentModule));
  }

  useEffect(() => {
    const root = rootRef.current;
    const current = root?.querySelector<HTMLElement>('[aria-current="page"]');
    const scroller = root?.closest<HTMLElement>('[data-sidebar-scroll]');
    if (!current || !scroller) return;
    const c = current.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    if (c.top < s.top + 48 || c.bottom > s.bottom - 48) {
      scroller.scrollTop += c.top - s.top - s.height / 2 + c.height / 2;
    }
  }, [pathname]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <nav ref={rootRef} aria-label="Course" className="text-[0.875rem]" data-testid="sidebar">
      {nav.map((track, ti) => {
        const refs = track.modules.flatMap((m) => m.lessons.map((l) => l.ref));
        const trackActive = pathname === strip(track.href) || pathname.startsWith(track.href);
        return (
          <div key={track.id} className={cn(ti > 0 && 'mt-6')}>
            <Link
              href={track.href}
              onClick={onNavigate}
              aria-current={pathname === strip(track.href) ? 'page' : undefined}
              className={cn(
                'group hover:bg-sunken flex items-baseline gap-2.5 rounded-sm px-2 py-1 transition-colors',
                trackActive ? 'text-ink' : 'text-ink-2',
              )}
            >
              <span
                className={cn('num font-mono text-[0.6875rem]', trackActive ? 'text-accent' : 'text-muted')}
              >
                {String(ti + 1).padStart(2, '0')}
              </span>
              <span className="font-serif text-[1.0625rem] leading-snug font-semibold">{track.title}</span>
              <span className="text-muted num ml-auto font-mono text-[0.6875rem]" title="Lessons done">
                {countDone(progress, refs)}/{refs.length}
              </span>
            </Link>
            <ul className="mt-1.5 space-y-px">
              {track.modules.map((mod) => {
                const key = `${track.id}/${mod.id}`;
                return (
                  <ModuleGroup
                    key={key}
                    title={mod.title}
                    done={countDone(
                      progress,
                      mod.lessons.map((l) => l.ref),
                    )}
                    total={mod.lessons.length}
                    open={open.has(key)}
                    onToggle={() => toggle(key)}
                  >
                    {mod.lessons.map((l) => {
                      const current = strip(l.href) === pathname;
                      const done = !!progress.done[l.ref];
                      const marker = done ? (
                        <TickCircle size={15} aria-hidden className="text-ok" />
                      ) : (
                        <span
                          className={cn(
                            'num font-mono text-[0.6875rem]',
                            current ? 'text-accent' : 'text-muted',
                          )}
                        >
                          {l.number}
                        </span>
                      );
                      if (!l.available) {
                        return (
                          <li key={l.ref}>
                            <span
                              className="text-muted grid grid-cols-[2rem_1fr] items-baseline rounded-sm py-[0.3125rem] pr-2 pl-2"
                              title="In preparation"
                              data-pending
                            >
                              <span className="num font-mono text-[0.6875rem]">{l.number}</span>
                              <span>
                                {l.title}
                                <span className="sr-only"> (in preparation)</span>
                              </span>
                            </span>
                          </li>
                        );
                      }
                      return (
                        <li key={l.ref}>
                          <Link
                            href={l.href}
                            onClick={onNavigate}
                            aria-current={current ? 'page' : undefined}
                            data-done={done || undefined}
                            className={cn(
                              'relative grid grid-cols-[2rem_1fr] items-start rounded-sm py-[0.3125rem] pr-2 pl-2 transition-colors',
                              current
                                ? 'bg-sunken text-ink before:bg-accent font-medium before:absolute before:inset-y-1.5 before:-left-[5.5px] before:w-0.5 before:rounded-full'
                                : 'text-ink-2 hover:bg-sunken/70 hover:text-ink',
                            )}
                          >
                            <span className="flex h-[1lh] items-center">{marker}</span>
                            <span>
                              {l.title}
                              {done ? <span className="sr-only"> (done)</span> : null}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ModuleGroup>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function ModuleGroup({
  title,
  done,
  total,
  open,
  onToggle,
  children,
}: {
  title: string;
  done: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="text-ink-2 hover:bg-sunken/70 hover:text-ink flex w-full cursor-pointer items-center gap-1.5 rounded-sm py-1.5 pr-2 pl-1.5 text-left transition-colors"
      >
        <ArrowDown2
          size={14}
          aria-hidden
          className={cn('text-muted shrink-0 transition-transform duration-150', !open && '-rotate-90')}
        />
        <span className="font-medium">{title}</span>
        <span className="text-muted num ml-auto font-mono text-[0.6875rem]">
          {done > 0 ? `${done}/${total}` : total}
        </span>
      </button>
      <ul id={id} hidden={!open} className="border-rule mt-px mb-2 ml-[0.9rem] space-y-px border-l pl-1">
        {children}
      </ul>
    </li>
  );
}
