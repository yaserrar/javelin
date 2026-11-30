'use client';

import { TickCircle } from 'iconsax-react';
import { setDone, useHydrated, useProgress } from '~/lib/progress';
import { cn } from '~/lib/utils';

export function MarkDone({ lessonRef, size = 'default' }: { lessonRef: string; size?: 'default' | 'lg' }) {
  const progress = useProgress();
  const hydrated = useHydrated();
  const done = hydrated && !!progress.done[lessonRef];
  return (
    <button
      type="button"
      aria-pressed={done}
      onClick={() => setDone(lessonRef, !done)}
      data-testid={size === 'lg' ? 'mark-done-lg' : 'mark-done'}
      className={cn(
        'group inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-sm border font-medium transition-colors',
        size === 'lg' ? 'h-11 px-5 text-[0.9375rem]' : 'h-9 px-3 text-[0.8125rem]',
        done
          ? 'border-ok/40 bg-ok-soft text-ok hover:border-ok/70'
          : 'border-rule-strong bg-raised text-ink hover:border-ink/40',
      )}
    >
      <TickCircle
        size={size === 'lg' ? 19 : 17}
        aria-hidden
        className={done ? 'text-ok' : 'text-muted group-hover:text-ink'}
      />
      {done ? 'Done' : 'Mark as done'}
    </button>
  );
}
