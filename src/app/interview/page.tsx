import type { Metadata } from 'next';
import { CodeBlock } from '~/components/content/code-block';
import { InterviewBank, type InterviewEntry } from '~/components/lookup/interview-bank';
import { availableEntries, availableRefs, getTrack, tracks } from '~/lib/content';
import { inlineToText } from '~/lib/inline';

export const metadata: Metadata = {
  title: 'Interview questions',
  description:
    'Every interview question of the course, with the answer a strong candidate gives: Java, design principles and Spring Boot.',
};

export default function InterviewPage() {
  const items: InterviewEntry[] = [];
  const codes: Record<string, React.ReactNode> = {};
  for (const e of availableEntries) {
    const track = getTrack(e.track)!;
    e.lesson!.interview.forEach((q, i) => {
      const id = `q-${e.track}-${e.slug}-${i + 1}`;
      items.push({
        id,
        q: q.q,
        a: q.a,
        qText: inlineToText(q.q),
        aText: inlineToText(q.a),
        track: e.track,
        trackShort: track.short,
        moduleId: e.moduleId,
        moduleTitle: e.moduleTitle,
        lessonTitle: e.title,
        href: `${e.href}#interview-${i + 1}`,
      });
      if (q.code) codes[id] = <CodeBlock code={q.code} />;
    });
  }
  return (
    <main id="main" className="mx-auto max-w-[76rem] px-4 pb-24 sm:px-8">
      <header className="pt-10 pb-6 sm:pt-14">
        <h1 className="font-serif text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.02em] sm:text-[3.25rem]">
          Interview questions
        </h1>
        <p className="text-ink-2 mt-3 max-w-[62ch] text-[1.125rem] leading-[1.6]">
          Every question from the lessons&apos; interview corners, in course order. Say your answer out loud,
          then open the model answer. Each one links back to the lesson that explains it.
        </p>
      </header>
      <InterviewBank
        items={items}
        codes={codes}
        liveRefs={[...availableRefs]}
        tracks={tracks.map((t) => ({
          id: t.id,
          short: t.short,
          modules: t.modules.map((m) => ({ id: m.id, title: m.title })),
        }))}
      />
    </main>
  );
}
