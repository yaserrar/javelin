'use client';

import Link from 'next/link';
import { countDone, useProgress } from '~/lib/progress';
import { cn } from '~/lib/utils';

/** A small ring: how much of the course is done. */
export function ProgressRing({
  value,
  size = 18,
  className,
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const r = (size - 3) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden
      className={cn('-rotate-90', className)}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--rule-strong)" strokeWidth="2" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(Math.max(value, 0), 1))}
        className="transition-[stroke-dashoffset] duration-500"
        opacity={value > 0 ? 1 : 0}
      />
    </svg>
  );
}

export function ProgressBadge({ refs }: { refs: string[] }) {
  const progress = useProgress();
  const done = countDone(progress, refs);
  const pct = refs.length ? Math.round((done / refs.length) * 100) : 0;
  return (
    <Link
      href="/#roadmap"
      data-testid="overall-progress"
      className="text-ink-2 hover:bg-sunken hover:text-ink hidden h-9 items-center gap-2 rounded-sm px-2 text-[0.8125rem] transition-colors sm:inline-flex"
      aria-label={`Your progress: ${done} of ${refs.length} lessons done`}
      title={`${done} of ${refs.length} lessons done`}
    >
      <ProgressRing value={done / Math.max(refs.length, 1)} />
      <span className="num font-mono text-xs">{pct}%</span>
    </Link>
  );
}
