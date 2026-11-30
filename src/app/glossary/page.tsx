import type { Metadata } from 'next';
import { GlossaryList, type GlossaryEntry } from '~/components/lookup/glossary-list';
import { availableEntries, availableRefs, getTrack, tracks } from '~/lib/content';
import { inlineToText } from '~/lib/inline';
import { slugify } from '~/lib/utils';

export const metadata: Metadata = {
  title: 'Glossary',
  description:
    'The Java and Spring vocabulary of the course, from bean to type erasure, each linked to the lesson that explains it.',
};

export default function GlossaryPage() {
  const byId = new Map<string, GlossaryEntry>();
  for (const e of availableEntries) {
    const track = getTrack(e.track)!;
    for (const g of e.lesson!.glossary ?? []) {
      const id = slugify(g.term);
      const entry = byId.get(id) ?? { id, term: g.term, defs: [] };
      entry.defs.push({
        definition: g.definition,
        text: inlineToText(g.definition),
        lessonTitle: e.title,
        href: e.href,
        track: e.track,
        trackShort: track.short,
      });
      byId.set(id, entry);
    }
  }
  const key = (t: string) => t.replace(/^[^\p{L}\p{N}]+/u, '');
  const items = [...byId.values()].sort((a, b) =>
    key(a.term).localeCompare(key(b.term), 'en', { sensitivity: 'base' }),
  );
  return (
    <main id="main" className="mx-auto max-w-[76rem] px-4 pb-24 sm:px-8">
      <header className="pt-10 pb-6 sm:pt-14">
        <h1 className="font-serif text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.02em] sm:text-[3.25rem]">
          Glossary
        </h1>
        <p className="text-ink-2 mt-3 max-w-[62ch] text-[1.125rem] leading-[1.6]">
          The words Java and Spring people use without explaining them, defined in a sentence or two and
          linked to the lesson where they come up.
        </p>
      </header>
      <GlossaryList
        items={items}
        liveRefs={[...availableRefs]}
        tracks={tracks.map((t) => ({ id: t.id, short: t.short }))}
      />
    </main>
  );
}
