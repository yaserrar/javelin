'use client';

// Side effects of a lesson page: remember the visit, and the j/k ←/→ shortcuts.
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { isTypingTarget } from '~/components/search/search-provider';
import { recordVisit } from '~/lib/progress';

export function LessonEffects({
  lessonRef,
  prev,
  next,
}: {
  lessonRef: string;
  prev?: string;
  next?: string;
}) {
  const router = useRouter();

  useEffect(() => {
    recordVisit(lessonRef);
  }, [lessonRef]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      const el = e.target as HTMLElement | null;
      // Arrows keep their meaning in radio groups, scrollable code and any open overlay.
      if (el?.closest?.('[role="radiogroup"], [role="dialog"], .scroll-x, [role="listbox"]')) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      const goNext = e.key === 'j' || e.key === 'ArrowRight';
      const goPrev = e.key === 'k' || e.key === 'ArrowLeft';
      if (goNext && next) {
        e.preventDefault();
        router.push(next);
      } else if (goPrev && prev) {
        e.preventDefault();
        router.push(prev);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, prev, next]);

  return null;
}
