'use client';

// Read aloud on a lesson page: the selection button, the player bar, the `l` shortcut, and
// clean-up when leaving the page. Renders nothing when the browser has no speech synthesis.
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { readLesson } from '~/components/listen/listen-buttons';
import { PlayerBar } from '~/components/listen/player-bar';
import { SelectionListen } from '~/components/listen/selection-listen';
import { isTypingTarget } from '~/components/search/search-provider';
import { initListen, stop, togglePlay, useListen, useSpeechSupported } from '~/lib/listen';

export function ListenRoot({ lessonTitle }: { lessonTitle: string }) {
  const supported = useSpeechSupported();
  const pathname = usePathname();
  const st = useListen();
  const status = st.status;

  useEffect(() => {
    if (supported) initListen();
  }, [supported]);

  // One reading per page: stop on navigation, unmount and page hide.
  useEffect(() => () => stop(), [pathname]);
  useEffect(() => {
    const onHide = () => stop();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  useEffect(() => {
    if (!supported) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'l' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isTypingTarget(e.target)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      e.preventDefault();
      if (status === 'idle') readLesson(lessonTitle);
      else togglePlay();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [supported, status, lessonTitle]);

  if (!supported) return null;
  return (
    <>
      <SelectionListen lessonTitle={lessonTitle} />
      <PlayerBar />
    </>
  );
}
