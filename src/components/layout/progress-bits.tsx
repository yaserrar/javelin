'use client';

// Small progress readouts filled in after hydration (the server renders the neutral state).
import Link from 'next/link';
import { ArrowRight, TickCircle } from 'iconsax-react';
import { countDone, useHydrated, useProgress } from '~/lib/progress';
import { cn } from '~/lib/utils';

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  label: string;
}) {
  const pct = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn('bg-rule h-1 overflow-hidden rounded-full', className)}
    >
      <div
        className="bg-accent h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function TrackProgress({ refs, label }: { refs: string[]; label: string }) {
  const progress = useProgress();
  const done = countDone(progress, refs);
  return (
    <div className="flex items-center gap-3" data-testid="track-progress">
      <ProgressBar value={done / Math.max(refs.length, 1)} label={label} className="w-full max-w-48 flex-1" />
      <span className="text-muted num text-[0.8125rem] whitespace-nowrap">
        {done} of {refs.length} done
      </span>
    </div>
  );
}

export function DoneTick({ lessonRef }: { lessonRef: string }) {
  const progress = useProgress();
  const hydrated = useHydrated();
  if (!hydrated || !progress.done[lessonRef]) return null;
  return (
    <span className="text-ok inline-flex items-center" data-done>
      <TickCircle size={17} aria-hidden />
      <span className="sr-only">Done</span>
    </span>
  );
}

/** "Start the track" / "Continue: <lesson>" / "Review the track". */
export function TrackCta({
  lessons,
  resume,
}: {
  lessons: { ref: string; href: string; title: string }[];
  resume?: boolean;
}) {
  const progress = useProgress();
  const hydrated = useHydrated();
  if (!lessons.length) return null;
  const started = hydrated && lessons.some((l) => progress.done[l.ref] || l.ref === progress.last?.ref);
  let nextUp = lessons.find((l) => !progress.done[l.ref]);
  // On the home page: pick up after the last lesson visited, like the "continue" card.
  const lastIndex =
    resume && hydrated && progress.last ? lessons.findIndex((l) => l.ref === progress.last!.ref) : -1;
  if (lastIndex >= 0) {
    const last = lessons[lastIndex];
    nextUp = progress.done[last.ref]
      ? (lessons.slice(lastIndex + 1).find((l) => !progress.done[l.ref]) ?? nextUp)
      : last;
  }
  const target = (hydrated && nextUp) || lessons[0];
  const text = !started ? 'Start with' : nextUp ? 'Continue with' : 'Review';
  return (
    <Link
      href={target.href}
      className="group bg-ink text-paper hover:bg-ink/85 inline-flex h-11 max-w-full items-center gap-2 rounded-sm px-5 text-[0.9375rem] font-medium transition-colors"
    >
      <span className="truncate">
        {text} <span className="font-semibold">{target.title}</span>
      </span>
      <ArrowRight
        size={17}
        aria-hidden
        className="shrink-0 transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}
