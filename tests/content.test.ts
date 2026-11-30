// Content integrity (spec §6–7): the curriculum and the lesson files agree, ids are unique, quiz
// answers exist, and every internal link and lesson ref leads somewhere real.
import { describe, expect, test } from 'vitest';
import { curriculum } from '~/content/curriculum';
import { lessonModules } from '~/content/registry.generated';
import type { Code, Lesson } from '~/content/schema';
import { inlineLinks, isExternal } from '~/lib/inline';
import { slugify } from '~/lib/utils';

const entries = curriculum.flatMap((t) =>
  t.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, track: t.id, ref: `${t.id}/${l.slug}` }))),
);
const byRef = new Map(entries.map((e) => [e.ref, e]));
const lessons = Object.entries(lessonModules);
const trackIds = new Set<string>(curriculum.map((t) => t.id));
/** Ids the lesson page itself uses: a section may not take them. */
const RESERVED = new Set([
  'main',
  'takeaways',
  'interview',
  'quiz',
  'sources',
  'related',
  'terms',
  'objectives-title',
]);
const glossaryIds = new Set(lessons.flatMap(([, l]) => (l.glossary ?? []).map((g) => slugify(g.term))));

/** Every Inline string of a lesson, with where it comes from. */
function inlineStrings(l: Lesson): [where: string, text: string][] {
  const out: [string, string][] = [['summary', l.summary]];
  const code = (where: string, c?: Code) => c?.caption && out.push([`${where} caption`, c.caption]);
  l.objectives.forEach((o, i) => out.push([`objective ${i + 1}`, o]));
  for (const s of l.sections) {
    s.blocks.forEach((b, i) => {
      const w = `section ${s.id} block ${i + 1}`;
      switch (b.type) {
        case 'p':
          out.push([w, b.text]);
          break;
        case 'list':
          b.items.forEach((t) => out.push([w, t]));
          break;
        case 'table':
          [...b.head, ...b.rows.flat()].forEach((t) => out.push([w, t]));
          if (b.caption) out.push([w, b.caption]);
          break;
        case 'callout':
          out.push([w, b.text]);
          break;
        case 'code':
          code(w, b);
          break;
        case 'compare':
          if (b.title) out.push([w, b.title]);
          if (b.note) out.push([w, b.note]);
          code(`${w} left`, b.left);
          code(`${w} right`, b.right);
          break;
      }
    });
  }
  l.takeaways.forEach((t, i) => out.push([`takeaway ${i + 1}`, t]));
  l.interview.forEach((q, i) => {
    out.push([`interview ${i + 1} q`, q.q], [`interview ${i + 1} a`, q.a]);
    code(`interview ${i + 1}`, q.code);
  });
  l.quiz.forEach((q, i) => {
    out.push([`quiz ${i + 1} q`, q.q], [`quiz ${i + 1} explain`, q.explain]);
    q.options.forEach((o) => out.push([`quiz ${i + 1} option`, o]));
    code(`quiz ${i + 1}`, q.code);
  });
  (l.glossary ?? []).forEach((g) => out.push([`glossary ${g.term}`, g.definition]));
  return out;
}

/** Problem with an internal href, or null when it resolves. */
function checkHref(href: string): string | null {
  if (isExternal(href)) return null;
  const [path, anchor] = href.split('#');
  if (path === '/' || path === '/interview/') return null;
  if (path === '/glossary/')
    return !anchor || glossaryIds.has(anchor) ? null : `unknown glossary term #${anchor}`;
  const track = /^\/([a-z]+)\/$/.exec(path);
  if (track) return trackIds.has(track[1]) ? null : `unknown track ${path}`;
  const m = /^\/([a-z]+)\/([a-z0-9-]+)\/$/.exec(path);
  if (!m) return `malformed internal link (expected /<track>/<slug>/): ${href}`;
  const ref = `${m[1]}/${m[2]}`;
  if (!byRef.has(ref)) return `no curriculum entry for ${ref}`;
  const target = lessonModules[ref];
  if (
    anchor &&
    target &&
    !target.sections.some((s) => s.id === anchor) &&
    !RESERVED.has(anchor) &&
    !/^interview-\d+$/.test(anchor)
  ) {
    return `no section #${anchor} in ${ref}`;
  }
  return null;
}

describe('lesson files', () => {
  test('there is at least one lesson', () => {
    expect(lessons.length).toBeGreaterThan(0);
  });

  test.each(lessons)('%s matches its curriculum entry (track, slug, title)', (ref, l) => {
    const entry = byRef.get(ref);
    expect(entry, `${ref} is not in the curriculum`).toBeDefined();
    expect(`${l.track}/${l.slug}`).toBe(ref);
    expect(l.title).toBe(entry!.title);
  });

  test.each(lessons)('%s has unique, kebab-case section ids', (_ref, l) => {
    const ids = l.sections.map((s) => s.id);
    expect(new Set(ids).size, `duplicate ids: ${ids.join(', ')}`).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(RESERVED.has(id), `#${id} is reserved by the lesson page`).toBe(false);
    }
  });

  test.each(lessons)('%s has quiz answers within the options', (_ref, l) => {
    l.quiz.forEach((q, i) => {
      expect(Number.isInteger(q.answer), `quiz ${i + 1}`).toBe(true);
      expect(q.answer, `quiz ${i + 1}`).toBeGreaterThanOrEqual(0);
      expect(q.answer, `quiz ${i + 1}`).toBeLessThan(q.options.length);
    });
  });

  test.each(lessons)('%s links only to pages that exist (or are planned)', (_ref, l) => {
    const problems = inlineStrings(l).flatMap(([where, text]) =>
      inlineLinks(text)
        .map((href) => checkHref(href))
        .filter((p): p is string => !!p)
        .map((p) => `${where}: ${p}`),
    );
    expect(problems).toEqual([]);
  });

  test.each(lessons)('%s prerequisites and related refs point to curriculum entries', (ref, l) => {
    for (const r of [...(l.prerequisites ?? []), ...(l.related ?? [])]) {
      const [path, anchor] = r.split('#');
      expect(byRef.has(path), `unknown ref ${r}`).toBe(true);
      expect(path, 'a lesson cannot refer to itself').not.toBe(ref);
      const target = lessonModules[path];
      if (anchor && target)
        expect(
          target.sections.map((s) => s.id),
          `unknown anchor in ${r}`,
        ).toContain(anchor);
    }
  });
});

describe('curriculum', () => {
  test('slugs are unique within each track', () => {
    for (const t of curriculum) {
      const slugs = t.modules.flatMap((m) => m.lessons.map((l) => l.slug));
      expect(new Set(slugs).size, t.id).toBe(slugs.length);
    }
  });

  // Lessons are still being written: this one is expected to fail until the course is complete.
  // Run it with CONTENT_COMPLETE=1.
  test.runIf(process.env.CONTENT_COMPLETE === '1')('every curriculum entry has a lesson file', () => {
    const missing = entries.filter((e) => !lessonModules[e.ref]).map((e) => e.ref);
    expect(missing, `${missing.length} lessons missing`).toEqual([]);
  });
});
