// Builds the search palette's index at build time (served as the static `/search-index.json`).
import { availableEntries, getTrack } from '~/lib/content';
import { inlineToText } from '~/lib/inline';
import type { SearchIndex, SearchItem } from '~/lib/search-types';
import { slugify } from '~/lib/utils';

export function buildSearchIndex(): SearchIndex {
  const lessons: SearchItem[] = [];
  const sections: SearchItem[] = [];
  const questions: SearchItem[] = [];
  const terms: SearchItem[] = [];
  for (const e of availableEntries) {
    const lesson = e.lesson!;
    const track = getTrack(e.track)!;
    const base = { r: e.ref, tr: e.track };
    lessons.push({
      ...base,
      k: 'lesson',
      t: e.title,
      s: `${track.short} · ${e.moduleTitle}`,
      u: e.href,
      b: inlineToText(lesson.summary),
    });
    for (const s of lesson.sections) {
      sections.push({ ...base, k: 'section', t: s.title, s: e.title, u: `${e.href}#${s.id}` });
    }
    lesson.interview.forEach((q, i) => {
      questions.push({
        ...base,
        k: 'question',
        t: inlineToText(q.q),
        s: e.title,
        u: `${e.href}#interview-${i + 1}`,
      });
    });
    for (const g of lesson.glossary ?? []) {
      terms.push({
        ...base,
        k: 'term',
        t: g.term,
        s: e.title,
        u: `/glossary/#${slugify(g.term)}`,
        b: inlineToText(g.definition),
      });
    }
  }
  return { v: 1, items: [...lessons, ...sections, ...questions, ...terms] };
}
