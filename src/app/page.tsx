import Link from 'next/link';
import { ArrowRight, MessageQuestion } from 'iconsax-react';
import { Compare } from '~/components/content/compare';
import { ContinueCard, TrackRowProgress } from '~/components/home/home-progress';
import { TrackCta } from '~/components/layout/progress-bits';
import type { CompareBlock } from '~/content/schema';
import {
  allEntries,
  availableEntries,
  courseStats,
  getTrack,
  SITE,
  trackEntries,
  trackStats,
  tracks,
} from '~/lib/content';
import { formatMinutes } from '~/lib/utils';

const STEPS = [
  [
    'Read',
    'Short sections, eight to fifteen minutes in all, with the TypeScript you know next to the Java you are learning.',
  ],
  [
    'Trust the code',
    `Every Java snippet is compiled against ${SITE.java} or ${SITE.boot}, and printed output is run and checked.`,
  ],
  [
    'Mind the traps',
    'Pitfall callouts name the JavaScript habits that bite in Java: string equality, null, checked exceptions.',
  ],
  [
    'Rehearse',
    'The interview corner asks what an interviewer would, with the answer a strong candidate gives.',
  ],
  ['Check yourself', 'A short quiz with an explanation for every answer. Your best score is kept.'],
  ['Mark it done', 'Progress stays in this browser, so you can pick up where you left off.'],
] as const;

const OUTCOMES = [
  'Read and write idiomatic modern Java without reaching for TypeScript habits.',
  'Explain SOLID, the main design patterns and layered or hexagonal architecture, with Java code.',
  'Explain how Spring works, the container, beans, proxies and auto-configuration, not just which annotation to add.',
  'Build, test, secure and ship a Spring Boot REST API on your own.',
  'Answer the usual Java and Spring interview questions clearly and precisely.',
];

function findSampleCompare(): CompareBlock | null {
  for (const e of availableEntries) {
    for (const s of e.lesson!.sections) {
      const b = s.blocks.find((x): x is CompareBlock => x.type === 'compare');
      if (b) return b;
    }
  }
  return null;
}

export default function HomePage() {
  const sample = findSampleCompare();
  const sampleEntry = sample
    ? availableEntries.find((e) => e.lesson!.sections.some((s) => s.blocks.includes(sample)))
    : undefined;
  const lessonsLite = availableEntries.map((e) => ({
    ref: e.ref,
    href: e.href,
    title: e.title,
    context: `${getTrack(e.track)!.short} · ${e.moduleTitle}`,
  }));

  return (
    <main id="main" className="mx-auto max-w-[76rem] px-4 sm:px-8">
      {/* Hero */}
      <section className="pt-14 pb-4 sm:pt-20 lg:pt-24" aria-labelledby="hero-title">
        <p className="text-muted font-mono text-xs tracking-wide">
          {SITE.java} <span className="text-faint">/</span> {SITE.boot} <span className="text-faint">/</span>{' '}
          for TypeScript developers
        </p>
        <h1
          id="hero-title"
          className="mt-5 max-w-[16ch] font-serif text-[2.875rem] leading-[1.02] font-semibold tracking-[-0.025em] sm:text-[4.25rem] lg:text-[5rem]"
        >
          From TypeScript to Spring Boot, <em className="text-accent font-medium">properly.</em>
        </h1>
        <p className="text-ink-2 mt-7 max-w-[58ch] text-[1.1875rem] leading-[1.6] sm:text-[1.3125rem]">
          A field manual for developers who already think in TypeScript and NestJS. Learn modern Java, the
          design principles interviewers ask about and how Spring really works, then build, test, secure and
          ship a Spring Boot API of your own.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <TrackCta lessons={lessonsLite} resume />
          <Link
            href="/interview/"
            className="border-rule-strong text-ink hover:border-ink/40 hover:bg-raised inline-flex h-11 items-center gap-2 rounded-sm border px-5 text-[0.9375rem] font-medium transition-colors"
          >
            <MessageQuestion size={18} aria-hidden className="text-muted" />
            Interview questions
          </Link>
        </div>
        <dl className="border-rule bg-rule mt-12 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-md border sm:grid-cols-4">
          {[
            ['Tracks', String(tracks.length)],
            ['Lessons', String(courseStats.total)],
            ['Per lesson', '8–15 min'],
            ['Java snippets', 'all compiled'],
          ].map(([k, v]) => (
            <div key={k} className="bg-paper px-4 py-3.5">
              <dt className="text-muted text-xs">{k}</dt>
              <dd className="text-ink num mt-1 font-serif text-xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <ContinueCard lessons={lessonsLite} allRefs={allEntries.map((e) => e.ref)} />
      </section>

      {/* Roadmap */}
      <section id="roadmap" aria-labelledby="roadmap-title" className="pt-20 sm:pt-28">
        <div className="border-ink/80 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
          <div>
            <h2
              id="roadmap-title"
              className="font-serif text-[2rem] leading-tight font-semibold sm:text-[2.5rem]"
            >
              The roadmap
            </h2>
            <p className="text-ink-2 mt-2 max-w-[56ch] text-[1.0625rem]">
              Four tracks, read in order. Each one assumes the previous, and the last puts all of it into one
              API.
            </p>
          </div>
        </div>
        <ol>
          {tracks.map((t) => {
            const stats = trackStats(t.id);
            const refs = trackEntries(t.id).map((e) => e.ref);
            return (
              <li key={t.id} className="border-rule border-b">
                <Link
                  href={t.href}
                  className="group grid gap-x-8 gap-y-4 py-8 md:grid-cols-[3.5rem_minmax(0,1fr)_15rem] md:py-10"
                  data-testid={`roadmap-${t.id}`}
                >
                  <span className="text-accent num font-mono text-sm">
                    {String(t.index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0">
                    <span className="text-ink flex items-center gap-2 font-serif text-[1.75rem] leading-tight font-semibold sm:text-[2rem]">
                      {t.title}
                      <ArrowRight
                        size={20}
                        aria-hidden
                        className="text-muted opacity-0 transition-[opacity,transform] group-hover:translate-x-1 group-hover:opacity-100"
                      />
                    </span>
                    <span className="text-ink-2 mt-2 block max-w-[60ch] text-[1.0625rem] leading-relaxed">
                      {t.tagline}
                    </span>
                    <span className="text-muted mt-4 flex flex-wrap gap-x-2 gap-y-1 text-sm">
                      {t.modules.map((m, i) => (
                        <span key={m.id}>
                          {i > 0 ? (
                            <span aria-hidden className="text-faint mr-2">
                              ·
                            </span>
                          ) : null}
                          {m.title}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="flex flex-col gap-3 md:pt-2">
                    <span className="text-muted num flex justify-between text-sm">
                      <span>{stats.total} lessons</span>
                      <span>{stats.minutes ? formatMinutes(stats.minutes) : ''}</span>
                    </span>
                    <TrackRowProgress refs={refs} label={`${t.title} progress`} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* How a lesson works */}
      <section aria-labelledby="how-title" className="pt-20 sm:pt-28">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div>
            <h2
              id="how-title"
              className="font-serif text-[2rem] leading-tight font-semibold sm:text-[2.5rem]"
            >
              How a lesson works
            </h2>
            <p className="text-ink-2 mt-3 text-[1.0625rem] leading-relaxed">
              Every lesson has the same anatomy, so you always know where you are and what comes next.
            </p>
            <p className="text-muted mt-6 text-sm leading-relaxed">
              Press <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">/</kbd>{' '}
              anywhere to search,{' '}
              <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">j</kbd>{' '}
              <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">k</kbd> to move
              between lessons, and{' '}
              <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">l</kbd> to listen
              to a lesson read aloud (or select any passage and press Listen).
            </p>
            <p className="text-muted mt-3 text-sm leading-relaxed" id="running-the-examples">
              Running the course on your own machine? Start the local Java runner with{' '}
              <code className="border-rule bg-code text-ink rounded-xs border px-1 font-mono text-xs">
                npm run runner
              </code>{' '}
              and every program marked <span className="text-ink-2">Output · verified</span> gets an{' '}
              <span className="text-ink-2">Edit &amp; run</span> button:{' '}
              <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">Cmd/Ctrl</kbd>{' '}
              <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-xs">Enter</kbd> runs
              your version.
            </p>
          </div>
          <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="border-rule border-t pt-4">
                <p className="flex items-baseline gap-3">
                  <span className="text-accent num font-mono text-xs">{String(i + 1).padStart(2, '0')}</span>
                  <span className="text-ink text-[1.0625rem] font-semibold">{title}</span>
                </p>
                <p className="text-ink-2 mt-2 text-[0.9688rem] leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
        </div>

        {sample && sampleEntry ? (
          <figure className="border-rule bg-raised mt-16 rounded-lg border p-4 sm:p-8">
            <figcaption className="text-muted mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span>
                From the lesson{' '}
                <Link href={sampleEntry.href} className="prose-link">
                  {sampleEntry.title}
                </Link>
              </span>
              <span className="text-xs">What you know, next to the Java way</span>
            </figcaption>
            <Compare block={sample} />
          </figure>
        ) : null}
      </section>

      {/* Outcomes */}
      <section aria-labelledby="outcomes-title" className="pt-20 pb-24 sm:pt-28 sm:pb-32">
        <h2
          id="outcomes-title"
          className="max-w-[22ch] font-serif text-[2rem] leading-tight font-semibold sm:text-[2.5rem]"
        >
          By the end, you can
        </h2>
        <ol className="border-ink/80 mt-8 border-t">
          {OUTCOMES.map((o, i) => (
            <li
              key={i}
              className="border-rule grid grid-cols-[2.5rem_1fr] items-baseline gap-4 border-b py-5 sm:grid-cols-[3.5rem_1fr]"
            >
              <span className="text-muted num font-mono text-sm">{String(i + 1).padStart(2, '0')}</span>
              <span className="text-ink max-w-[52ch] font-serif text-[1.3125rem] leading-snug sm:text-[1.5rem]">
                {o}
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <TrackCta lessons={lessonsLite} resume />
          <span className="text-muted text-sm">Free, no account. Progress is kept in your browser.</span>
        </div>
      </section>
    </main>
  );
}
