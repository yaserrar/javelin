'use client';

import { useId, useState } from 'react';
import { ArrowDown2 } from 'iconsax-react';
import { cn } from '~/lib/utils';

export type InterviewItemView = { q: React.ReactNode; a: React.ReactNode; code?: React.ReactNode };

/** Questions an interviewer would ask, each answer revealed on click (WAI-ARIA accordion). */
export function InterviewCorner({ items }: { items: InterviewItemView[] }) {
  return (
    <ol className="divide-rule border-rule divide-y border-y" data-testid="interview-corner">
      {items.map((item, i) => (
        <InterviewItem key={i} n={i + 1} item={item} />
      ))}
    </ol>
  );
}

function InterviewItem({ n, item }: { n: number; item: InterviewItemView }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li id={`interview-${n}`}>
      <h3 className="text-base">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="group flex w-full cursor-pointer items-start gap-4 py-4 text-left"
        >
          <span className="text-muted num mt-0.5 w-7 shrink-0 font-mono text-xs">Q{n}</span>
          <span data-speak className="text-ink group-hover:text-accent flex-1 text-[1.0625rem] leading-snug font-medium">
            {item.q}
          </span>
          <span className="text-muted mt-0.5 flex shrink-0 items-center gap-1 text-[0.8125rem] font-normal">
            <span className="hidden sm:inline">{open ? 'Hide answer' : 'Show answer'}</span>
            <ArrowDown2
              size={15}
              aria-hidden
              className={cn('transition-transform duration-150', open && 'rotate-180')}
            />
          </span>
        </button>
      </h3>
      <div id={id} role="region" aria-label={`Answer ${n}`} hidden={!open} className="pb-5 pl-11" data-answer>
        <div data-speak className="border-accent-rule text-ink-2 max-w-[68ch] border-l-2 pl-4 text-[1rem] leading-[1.7]">
          {item.a}
        </div>
        {item.code ? <div className="mt-4">{item.code}</div> : null}
      </div>
    </li>
  );
}
