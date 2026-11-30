'use client';

import { Headphone, Pause, Play } from 'iconsax-react';
import { lessonParts, sentencesFromElements, speakableIn } from '~/lib/listen-dom';
import { pause, resume, startReading, useListen, useSpeechSupported } from '~/lib/listen';
import { cn } from '~/lib/utils';

export function readLesson(title: string) {
  startReading({
    source: 'lesson',
    title,
    subtitle: 'Whole lesson',
    sentences: sentencesFromElements(speakableIn(lessonParts())),
  });
}

export function readSection(id: string, title: string, lessonTitle: string) {
  const section = document.querySelector(`[data-listen-section="${CSS.escape(id)}"]`);
  if (!section) return;
  startReading({
    source: `section:${id}`,
    title,
    subtitle: lessonTitle,
    sentences: sentencesFromElements(speakableIn([section])),
  });
}

/** "Listen" in the lesson meta row: reads the whole lesson, then pauses / resumes it. */
export function ListenLessonButton({ title }: { title: string }) {
  const supported = useSpeechSupported();
  const st = useListen();
  if (!supported) return null;
  const mine = st.source === 'lesson';
  const playing = mine && st.status === 'playing';
  const paused = mine && st.status === 'paused';
  return (
    <button
      type="button"
      onClick={() => (playing ? pause() : paused ? resume() : readLesson(title))}
      data-testid="listen-lesson"
      aria-keyshortcuts="l"
      title={playing ? 'Pause (L)' : 'Listen to the lesson (L)'}
      className={cn(
        'group inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-sm border px-3 text-[0.8125rem] font-medium transition-colors',
        mine ? 'border-ink/40 bg-sunken text-ink' : 'border-rule-strong bg-raised text-ink hover:border-ink/40',
      )}
    >
      {playing ? (
        <Pause size={17} aria-hidden className="text-accent" />
      ) : paused ? (
        <Play size={17} aria-hidden className="text-accent" />
      ) : (
        <Headphone size={17} aria-hidden className="text-muted group-hover:text-ink" />
      )}
      {playing ? 'Pause' : paused ? 'Resume' : 'Listen'}
    </button>
  );
}

/** A discreet icon button beside a section heading: reads that section from its start. */
export function ListenSectionButton({ id, title, lessonTitle }: { id: string; title: string; lessonTitle: string }) {
  const supported = useSpeechSupported();
  const st = useListen();
  if (!supported) return null;
  const mine = st.source === `section:${id}`;
  const playing = mine && st.status === 'playing';
  return (
    <button
      type="button"
      onClick={() => (playing ? pause() : mine && st.status === 'paused' ? resume() : readSection(id, title, lessonTitle))}
      aria-label={playing ? `Pause reading “${title}”` : `Listen to “${title}”`}
      title={playing ? 'Pause' : 'Listen to this section'}
      data-testid="listen-section"
      data-section={id}
      className={cn(
        'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center self-center rounded-sm transition-[opacity,color,background-color] hover:bg-sunken hover:text-ink focus-visible:opacity-100',
        mine ? 'text-accent opacity-100' : 'text-muted opacity-70 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
      )}
    >
      {playing ? <Pause size={17} aria-hidden /> : <Headphone size={17} aria-hidden />}
    </button>
  );
}
