import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight2, Clock, ExportSquare, Level, TickCircle } from 'iconsax-react';
import { Blocks } from '~/components/content/blocks';
import { CodeBlock } from '~/components/content/code-block';
import { Rich } from '~/components/content/rich';
import { InterviewCorner } from '~/components/lesson/interview-corner';
import { LessonEffects } from '~/components/lesson/lesson-effects';
import { MarkDone } from '~/components/lesson/mark-done';
import { ListenLessonButton } from '~/components/listen/listen-buttons';
import { ListenRoot } from '~/components/listen/listen-root';
import { PrevNext } from '~/components/lesson/prev-next';
import { Quiz } from '~/components/lesson/quiz';
import { SectionHeading } from '~/components/lesson/section-heading';
import { MobileToc, Toc, type TocItem } from '~/components/lesson/toc';
import {
  availableEntries,
  getEntry,
  getLesson,
  getTrack,
  levelLabel,
  prevNext,
  type Entry,
} from '~/lib/content';
import { inlineToText } from '~/lib/inline';
import { slugify } from '~/lib/utils';

type Params = { track: string; lesson: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return availableEntries.map((e) => ({ track: e.track, lesson: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { track, lesson } = await params;
  const entry = getLesson(track, lesson);
  if (!entry) return {};
  const t = getTrack(track)!;
  return {
    title: `${entry.lesson.title} · ${t.short}`,
    description: inlineToText(entry.lesson.summary),
    openGraph: {
      title: entry.lesson.title,
      description: inlineToText(entry.lesson.summary),
      type: 'article',
    },
  };
}

function RefLink({ entry }: { entry: Entry }) {
  if (!entry.lesson) {
    return (
      <span className="text-muted" title="In preparation">
        {entry.title}
        <span className="sr-only"> (in preparation)</span>
      </span>
    );
  }
  return (
    <Link href={entry.href} className="prose-link">
      {entry.title}
    </Link>
  );
}

export default async function LessonPage({ params }: { params: Promise<Params> }) {
  const { track: trackId, lesson: slug } = await params;
  const entry = getLesson(trackId, slug);
  if (!entry) notFound();
  const { lesson } = entry;
  const track = getTrack(trackId)!;
  const { prev, next } = prevNext(entry.ref);
  const prereqs = (lesson.prerequisites ?? []).map(getEntry).filter((e): e is Entry => !!e);
  const related = (lesson.related ?? []).map(getEntry).filter((e): e is Entry => !!e);
  const glossary = lesson.glossary ?? [];

  const toc: TocItem[] = [
    ...lesson.sections.map((s) => ({ id: s.id, title: s.title })),
    { id: 'takeaways', title: 'Key takeaways', minor: true },
    ...(lesson.interview.length ? [{ id: 'interview', title: 'Interview corner', minor: true }] : []),
    ...(lesson.quiz.length ? [{ id: 'quiz', title: 'Check yourself', minor: true }] : []),
  ];

  return (
    <div className="px-4 sm:px-8 lg:px-10 xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-12">
      <LessonEffects lessonRef={entry.ref} prev={prev?.href} next={next?.href} />
      <ListenRoot lessonTitle={lesson.title} />
      <main id="main" className="max-w-[52rem] min-w-0 pt-8 pb-20 lg:pt-12" data-lesson={entry.ref}>
        {/* Header */}
        <nav aria-label="Breadcrumb" className="text-muted text-[0.8125rem]">
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <li>
              <Link href={track.href} className="hover:text-ink transition-colors">
                {track.title}
              </Link>
            </li>
            <li aria-hidden>
              <ArrowRight2 size={12} />
            </li>
            <li>
              <Link href={`${track.href}#${entry.moduleId}`} className="hover:text-ink transition-colors">
                {entry.moduleTitle}
              </Link>
            </li>
            <li aria-hidden>
              <ArrowRight2 size={12} />
            </li>
            <li aria-current="page" className="text-muted num font-mono text-xs">
              {entry.number}
            </li>
          </ol>
        </nav>

        <div data-listen-part="intro">
          <h1
            data-speak
            className="mt-5 font-serif text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.02em] sm:text-[3.25rem]"
          >
            {lesson.title}
          </h1>
          <p data-speak className="text-ink-2 mt-4 max-w-[60ch] text-[1.1875rem] leading-[1.6] sm:text-[1.25rem]">
            <Rich text={lesson.summary} />
          </p>
        </div>

        <div className="border-rule text-muted mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 border-y py-3 text-[0.8125rem]">
          <span className="inline-flex items-center gap-1.5" title="Level">
            <Level size={16} aria-hidden />
            <span className="sr-only">Level: </span>
            {levelLabel[lesson.level]}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock size={16} aria-hidden />
            {lesson.minutes} min
          </span>
          {prereqs.length ? (
            <span className="min-w-0 flex-1 basis-60">
              Before this:{' '}
              {prereqs.map((p, i) => (
                <span key={p.ref}>
                  {i > 0 ? ', ' : null}
                  <RefLink entry={p} />
                </span>
              ))}
            </span>
          ) : (
            <span className="flex-1" />
          )}
          <span className="flex shrink-0 items-center gap-2">
            <ListenLessonButton title={lesson.title} />
            <MarkDone lessonRef={entry.ref} />
          </span>
        </div>

        <MobileToc items={toc} />

        {/* You'll learn */}
        <section aria-labelledby="objectives-title" className="mt-8 xl:mt-10" data-listen-part="objectives">
          <h2
            data-speak
            id="objectives-title"
            className="text-muted text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
          >
            You&apos;ll learn to
          </h2>
          <ul className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {lesson.objectives.map((o, i) => (
              <li key={i} data-speak className="text-ink-2 flex gap-3 text-[0.9688rem] leading-snug">
                <span aria-hidden className="bg-accent mt-[0.2rem] h-3.5 w-px shrink-0" />
                <span>
                  <Rich text={o} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Sections */}
        {lesson.sections.map((s, i) => (
          <section
            key={s.id}
            aria-labelledby={s.id}
            data-section={s.id}
            data-listen-part="section"
            data-listen-section={s.id}
          >
            <SectionHeading
              id={s.id}
              number={String(i + 1).padStart(2, '0')}
              listen={{ title: s.title, lessonTitle: lesson.title }}
            >
              {s.title}
            </SectionHeading>
            <Blocks blocks={s.blocks} />
          </section>
        ))}

        {/* Takeaways */}
        <section aria-labelledby="takeaways" data-listen-part="takeaways" data-listen-section="takeaways">
          <SectionHeading id="takeaways" listen={{ title: 'Key takeaways', lessonTitle: lesson.title }}>
            Key takeaways
          </SectionHeading>
          <ul className="max-w-[68ch] space-y-3">
            {lesson.takeaways.map((t, i) => (
              <li key={i} data-speak className="flex gap-3 text-[1.0625rem] leading-[1.65]">
                <TickCircle size={19} aria-hidden className="text-ok mt-[0.2rem] shrink-0" />
                <span>
                  <Rich text={t} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Interview corner */}
        {lesson.interview.length ? (
          <section aria-labelledby="interview">
            <SectionHeading id="interview">Interview corner</SectionHeading>
            <p className="text-muted -mt-2 mb-6 max-w-[64ch] text-[0.9688rem]">
              What an interviewer is likely to ask, and what a strong answer sounds like. Answer out loud
              first, then open it. All questions live in the{' '}
              <Link href="/interview/" className="prose-link">
                interview bank
              </Link>
              .
            </p>
            <InterviewCorner
              items={lesson.interview.map((q) => ({
                q: <Rich text={q.q} />,
                a: <Rich text={q.a} />,
                code: q.code ? <CodeBlock code={q.code} /> : undefined,
              }))}
            />
          </section>
        ) : null}

        {/* Quiz */}
        {lesson.quiz.length ? (
          <section aria-labelledby="quiz">
            <SectionHeading id="quiz">Check yourself</SectionHeading>
            <p className="text-muted -mt-2 mb-6 text-[0.9688rem]">
              {lesson.quiz.length} questions. Pick an answer and check it: you&apos;ll see why right away.
            </p>
            <Quiz
              lessonRef={entry.ref}
              items={lesson.quiz.map((q) => ({
                q: <Rich text={q.q} />,
                options: q.options.map((o, j) => <Rich key={j} text={o} />),
                answer: q.answer,
                explain: <Rich text={q.explain} />,
                code: q.code ? <CodeBlock code={q.code} /> : undefined,
              }))}
            />
          </section>
        ) : null}

        {/* References */}
        <div className="border-rule mt-16 grid gap-10 border-t pt-10 md:grid-cols-2">
          <section aria-labelledby="sources">
            <h2
              id="sources"
              className="text-muted text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
            >
              Sources
            </h2>
            <ul className="mt-3 space-y-2.5 text-[0.9375rem]">
              {lesson.sources.map((s) => (
                <li key={s.url}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group text-ink-2 hover:text-ink inline-flex gap-2"
                  >
                    <ExportSquare
                      size={16}
                      aria-hidden
                      className="text-muted group-hover:text-accent mt-[0.2rem] shrink-0"
                    />
                    <span className="decoration-rule-strong group-hover:decoration-accent leading-snug underline underline-offset-3">
                      {s.title}
                    </span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  <span className="text-muted mt-0.5 block pl-6 text-xs">
                    {new URL(s.url).hostname.replace(/^www\./, '')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          {related.length ? (
            <section aria-labelledby="related">
              <h2
                id="related"
                className="text-muted text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
              >
                Related lessons
              </h2>
              <ul className="mt-3 space-y-2.5 text-[0.9375rem]">
                {related.map((r) => (
                  <li key={r.ref} className="leading-snug">
                    <RefLink entry={r} />
                    <span className="text-muted mt-0.5 block text-xs">
                      {getTrack(r.track)!.short} · {r.moduleTitle}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {glossary.length ? (
            <section aria-labelledby="terms" className="md:col-span-2">
              <h2
                id="terms"
                className="text-muted text-[0.6875rem] font-semibold tracking-[0.08em] uppercase"
              >
                Terms in this lesson
              </h2>
              <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {glossary.map((g) => (
                  <div key={g.term}>
                    <dt>
                      <Link
                        href={`/glossary/#${slugify(g.term)}`}
                        className="text-ink hover:text-accent font-serif text-[1.0625rem] font-semibold"
                      >
                        {g.term}
                      </Link>
                    </dt>
                    <dd className="text-ink-2 mt-1 text-[0.9375rem] leading-relaxed">
                      <Rich text={g.definition} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>

        <div className="border-rule bg-raised mt-12 flex flex-col items-start gap-4 rounded-md border px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-ink font-serif text-xl font-semibold">Finished “{lesson.title}”?</p>
            <p className="text-muted mt-1 text-sm">Mark it done: your progress stays in this browser.</p>
          </div>
          <MarkDone lessonRef={entry.ref} size="lg" />
        </div>

        <div className="mt-8">
          <PrevNext prev={prev} next={next} />
        </div>
      </main>

      <aside className="hidden xl:block">
        <div className="sticky top-[calc(var(--header-h)+3rem)] max-h-[calc(100dvh-var(--header-h)-4rem)] overflow-y-auto pb-6">
          <Toc items={toc} />
          <p className="border-rule text-muted mt-6 border-t pt-4 text-xs leading-relaxed">
            <a href="#main" className="hover:text-ink">
              Back to top
            </a>
          </p>
        </div>
      </aside>
    </div>
  );
}
