import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Rich } from '~/components/content/rich';
import { DoneTick, TrackCta, TrackProgress } from '~/components/layout/progress-bits';
import { getTrack, levelLabel, trackEntries, trackStats, tracks } from '~/lib/content';
import { formatMinutes, plural } from '~/lib/utils';

type Params = { track: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return tracks.map((t) => ({ track: t.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const t = getTrack((await params).track);
  return t ? { title: t.title, description: t.tagline } : {};
}

export default async function TrackPage({ params }: { params: Promise<Params> }) {
  const track = getTrack((await params).track);
  if (!track) notFound();
  const entries = trackEntries(track.id);
  const stats = trackStats(track.id);
  const available = entries.filter((e) => e.lesson);

  return (
    <main id="main" className="max-w-[58rem] px-4 pt-10 pb-24 sm:px-8 lg:px-12 lg:pt-14">
      <p className="text-accent num font-mono text-xs tracking-wide">
        Track {String(track.index + 1).padStart(2, '0')}
      </p>
      <h1 className="mt-3 font-serif text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.02em] sm:text-[3.25rem]">
        {track.title}
      </h1>
      <p className="text-ink-2 mt-4 max-w-[58ch] text-[1.1875rem] leading-[1.6] sm:text-[1.25rem]">
        {track.tagline}
      </p>

      <dl className="border-rule mt-8 flex flex-wrap gap-x-8 gap-y-3 border-y py-4 text-sm">
        <div>
          <dt className="text-muted">Modules</dt>
          <dd className="text-ink num mt-0.5 font-medium">{track.modules.length}</dd>
        </div>
        <div>
          <dt className="text-muted">Lessons</dt>
          <dd className="text-ink num mt-0.5 font-medium">
            {stats.available === stats.total ? stats.total : `${stats.available} ready of ${stats.total}`}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Reading time</dt>
          <dd className="text-ink num mt-0.5 font-medium">
            {stats.minutes ? formatMinutes(stats.minutes) : '—'}
          </dd>
        </div>
        <div className="min-w-48 flex-1">
          <dt className="text-muted">Your progress</dt>
          <dd className="mt-1.5">
            <TrackProgress refs={entries.map((e) => e.ref)} label={`${track.title} progress`} />
          </dd>
        </div>
      </dl>

      <div className="mt-8">
        <TrackCta lessons={available.map((e) => ({ ref: e.ref, href: e.href, title: e.title }))} />
      </div>

      <ol className="mt-14 space-y-14">
        {track.modules.map((mod, mi) => {
          const list = entries.filter((e) => e.moduleId === mod.id);
          const ready = list.filter((e) => e.lesson).length;
          const minutes = list.reduce((s, e) => s + (e.lesson?.minutes ?? 0), 0);
          return (
            <li key={mod.id} id={mod.id} data-module={mod.id}>
              <div className="border-ink/80 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b pb-3">
                <span className="text-accent num font-mono text-xs">{String(mi + 1).padStart(2, '0')}</span>
                <h2 className="font-serif text-[1.625rem] leading-tight font-semibold">{mod.title}</h2>
                <span className="text-muted num ml-auto text-[0.8125rem]">
                  {plural(list.length, 'lesson')}
                  {ready === list.length ? ` · ${formatMinutes(minutes)}` : ` · ${ready} ready`}
                </span>
              </div>
              <ol>
                {list.map((e) => (
                  <li key={e.ref} className="border-rule border-b" data-lesson-row={e.ref}>
                    {e.lesson ? (
                      <Link
                        href={e.href}
                        className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-3 py-4 transition-colors sm:grid-cols-[2.75rem_1fr_6.5rem_4rem_1.5rem]"
                      >
                        <span className="text-muted num font-mono text-xs">{e.number}</span>
                        <span className="min-w-0">
                          <span className="text-ink group-hover:text-accent block text-[1.0625rem] leading-snug font-medium">
                            {e.title}
                          </span>
                          <span className="text-muted mt-1 block text-[0.9063rem] leading-snug">
                            <Rich text={e.lesson.summary} plain />
                          </span>
                          <span className="text-muted mt-1.5 flex gap-3 text-xs sm:hidden">
                            <span>{levelLabel[e.lesson.level]}</span>
                            <span className="num">{e.lesson.minutes} min</span>
                          </span>
                        </span>
                        <span className="text-muted hidden text-[0.8125rem] sm:block">
                          {levelLabel[e.lesson.level]}
                        </span>
                        <span className="text-muted num hidden text-right text-[0.8125rem] sm:block">
                          {e.lesson.minutes} min
                        </span>
                        <span className="flex justify-end self-center">
                          <DoneTick lessonRef={e.ref} />
                        </span>
                      </Link>
                    ) : (
                      <div
                        className="grid grid-cols-[2.5rem_1fr] items-baseline gap-x-3 py-4 sm:grid-cols-[2.75rem_1fr_auto]"
                        data-pending
                      >
                        <span className="text-muted num font-mono text-xs">{e.number}</span>
                        <span className="text-muted text-[1.0625rem] leading-snug">{e.title}</span>
                        <span className="text-muted col-start-2 mt-1 text-xs sm:col-start-auto sm:mt-0">
                          In preparation
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
