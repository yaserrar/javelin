'use client';

// "On this page": a sticky list with scroll-spy on wide screens, a disclosure at the top of the
// lesson on narrower ones.
import { useEffect, useState } from 'react';
import { ArrowDown2, TextalignLeft } from 'iconsax-react';
import { cn } from '~/lib/utils';

export type TocItem = { id: string; title: string; minor?: boolean };

function useActiveId(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = 160;
      let current: string | null = null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top - offset <= 0) current = id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) current = ids[ids.length - 1] ?? current;
      setActive(current ?? ids[0] ?? null);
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

export function Toc({ items }: { items: TocItem[] }) {
  const [ids] = useState(() => items.map((i) => i.id));
  const active = useActiveId(ids);
  return (
    <nav aria-label="On this page" data-testid="toc">
      <p className="text-muted mb-3 flex items-center gap-2 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase">
        <TextalignLeft size={14} aria-hidden />
        On this page
      </p>
      <ul className="border-rule space-y-px border-l text-[0.8125rem] leading-snug">
        {items.map((item) => {
          const on = item.id === active;
          return (
            <li key={item.id} className={cn(item.minor && 'first-of-type:mt-0')}>
              <a
                href={`#${item.id}`}
                aria-current={on ? 'location' : undefined}
                className={cn(
                  '-ml-px block border-l py-1.5 pl-3.5 transition-colors',
                  on
                    ? 'border-accent text-ink'
                    : 'text-muted hover:border-rule-strong hover:text-ink-2 border-transparent',
                  item.minor && 'text-[0.78rem]',
                )}
              >
                {item.title}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MobileToc({ items }: { items: TocItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-rule my-8 rounded-md border xl:hidden" data-testid="toc-mobile">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="toc-mobile-list"
        onClick={() => setOpen((o) => !o)}
        className="text-ink flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left text-sm font-medium"
      >
        <TextalignLeft size={17} aria-hidden className="text-muted" />
        On this page
        <span className="text-muted num ml-1 font-mono text-xs font-normal">{items.length}</span>
        <ArrowDown2
          size={15}
          aria-hidden
          className={cn('text-muted ml-auto transition-transform', open && 'rotate-180')}
        />
      </button>
      <ol id="toc-mobile-list" hidden={!open} className="border-rule border-t px-4 py-3 text-[0.9375rem]">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={() => setOpen(false)}
              className="text-ink-2 hover:text-accent flex gap-3 py-1.5 transition-colors"
            >
              {item.title}
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
