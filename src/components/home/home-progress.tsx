'use client';

import Link from 'next/link';
import { ArrowRight, Clock } from 'iconsax-react';
import { ProgressBar } from '~/components/layout/progress-bits';
import { countDone, useHydrated, useProgress } from '~/lib/progress';

type LessonLite = { ref: string; href: string; title: string; context: string };

/** "Continue where you left off": only shown once there is something to continue. */
export function ContinueCard({ lessons, allRefs }: { lessons: LessonLite[]; allRefs: string[] }) {
  const progress = useProgress();
  const hydrated = useHydrated();
  if (!hydrated || !progress.last) return null;
  const last = lessons.find((l) => l.ref === progress.last!.ref);
  if (!last) return null;
  // Finished the last one? Point at the next lesson not done yet, after it.
  const i = lessons.findIndex((l) => l.ref === last.ref);
  const target = progress.done[last.ref]
    ? (lessons.slice(i + 1).find((l) => !progress.done[l.ref]) ?? last)
    : last;
  const done = countDone(progress, allRefs);
  return (
    <section
      aria-labelledby="continue-title"
      data-testid="continue-card"
      className="border-rule-strong bg-raised mt-12 flex flex-col gap-5 rounded-md border p-5 sm:flex-row sm:items-center sm:p-6"
    >
      <div className="min-w-0 flex-1">
        <h2
          id="continue-title"
          className="text-muted flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
        >
          <Clock size={14} aria-hidden />
          {target === last ? 'Continue where you left off' : 'Up next'}
        </h2>
        <p className="text-ink mt-2 font-serif text-[1.5rem] leading-tight font-semibold">{target.title}</p>
        <p className="text-muted mt-1 text-sm">{target.context}</p>
        <div className="mt-4 flex max-w-sm items-center gap-3">
          <ProgressBar
            value={done / Math.max(allRefs.length, 1)}
            label="Course progress"
            className="flex-1"
          />
          <span className="text-muted num text-xs whitespace-nowrap">
            {done} of {allRefs.length} done
          </span>
        </div>
      </div>
      <Link
        href={target.href}
        className="group bg-ink text-paper hover:bg-ink/85 inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-sm px-5 text-[0.9375rem] font-medium transition-colors"
      >
        Resume
        <ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}

export function TrackRowProgress({ refs, label }: { refs: string[]; label: string }) {
  const progress = useProgress();
  const done = countDone(progress, refs);
  return (
    <div className="flex items-center gap-3" data-testid="home-track-progress">
      <ProgressBar value={done / Math.max(refs.length, 1)} label={label} className="flex-1" />
      <span className="text-muted num w-14 text-right text-xs">
        {done}/{refs.length}
      </span>
    </div>
  );
}
