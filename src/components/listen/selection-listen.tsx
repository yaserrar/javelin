'use client';

// A small "Listen" button that floats over a text selection in the lesson. Above the selection,
// below it near the top edge, always inside the viewport.
import { useEffect, useRef, useState } from 'react';
import { Headphone } from 'iconsax-react';
import { sentencesFromSelection, speakableIn } from '~/lib/listen-dom';
import { startReading } from '~/lib/listen';

const W = 96;
const H = 34;
const GAP = 10;
const TOP_LIMIT = 56 + 8; // under the sticky header

type Pos = { top: number; left: number; placement: 'above' | 'below' };

export function SelectionListen({ lessonTitle }: { lessonTitle: string }) {
  const [pos, setPos] = useState<Pos | null>(null);
  const rangeRef = useRef<Range | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const sel = window.getSelection();
      const scope = document.querySelector('main[data-lesson]');
      if (!sel || sel.isCollapsed || !sel.rangeCount || !scope || !sel.toString().trim()) {
        rangeRef.current = null;
        setPos(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!scope.contains(range.commonAncestorContainer) || !speakableIn([scope]).some((el) => range.intersectsNode(el))) {
        rangeRef.current = null;
        setPos(null);
        return;
      }
      rangeRef.current = range.cloneRange();
      const box = range.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      let placement: Pos['placement'] = 'above';
      let top = box.top - H - GAP;
      if (top < TOP_LIMIT) {
        placement = 'below';
        top = box.bottom + GAP;
      }
      top = Math.min(Math.max(top, TOP_LIMIT), vh - H - 8);
      const left = Math.min(Math.max(box.left + box.width / 2 - W / 2, 8), vw - W - 8);
      setPos({ top, left, placement });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    document.addEventListener('selectionchange', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  if (!pos) return null;

  function read() {
    const range = rangeRef.current;
    const scope = document.querySelector('main[data-lesson]');
    if (!range || !scope) return;
    const sentences = sentencesFromSelection(range, scope);
    window.getSelection()?.removeAllRanges();
    setPos(null);
    startReading({ source: 'selection', title: 'Selected text', subtitle: lessonTitle, sentences });
  }

  return (
    <button
      type="button"
      // Keep the selection: the click must not collapse it before it is read.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.preventDefault()}
      onClick={read}
      data-testid="listen-selection"
      data-placement={pos.placement}
      style={{ top: pos.top, left: pos.left, width: W, height: H }}
      className="fixed z-40 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-ink/10 bg-ink text-[0.8125rem] font-medium text-paper shadow-pop transition-colors animate-in fade-in-0 zoom-in-95 hover:bg-ink/85"
    >
      <Headphone size={16} aria-hidden />
      Listen
    </button>
  );
}
