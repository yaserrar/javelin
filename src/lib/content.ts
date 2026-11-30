// The data layer: the curriculum (order, titles) joined with the lesson files that exist so far
// (`registry.generated.ts`). Lessons are written in parallel, so every lookup works with any
// subset: an entry without a file is "in preparation" (listed, never linked).
import { curriculum, type Track } from '~/content/curriculum';
import { lessonModules } from '~/content/registry.generated';
import type { Lesson, TrackId } from '~/content/schema';
import { hrefToRef, makeIsLive, refToHref } from '~/lib/links';

export type Entry = {
  /** `java/records` */
  ref: string;
  track: TrackId;
  slug: string;
  /** Title from the curriculum (the lesson file must match it). */
  title: string;
  /** `/java/records/` */
  href: string;
  moduleId: string;
  moduleTitle: string;
  /** "3.6": module number and lesson number inside the track. */
  number: string;
  /** Position in the whole course, 0-based. */
  order: number;
  lesson: Lesson | null;
};

export type TrackInfo = Track & { index: number; href: string };

export const SITE = {
  name: 'Javelin',
  description:
    'Learn modern Java, design principles and Spring Boot from a TypeScript background, until you can build, test, secure and ship a Spring API and explain it in an interview.',
  java: 'Java 21',
  boot: 'Spring Boot 4.2',
} as const;

const entries: Entry[] = [];
const byRef = new Map<string, Entry>();
for (const track of curriculum) {
  track.modules.forEach((mod, mi) => {
    mod.lessons.forEach((l, li) => {
      const ref = `${track.id}/${l.slug}`;
      const entry: Entry = {
        ref,
        track: track.id,
        slug: l.slug,
        title: l.title,
        href: `/${track.id}/${l.slug}/`,
        moduleId: mod.id,
        moduleTitle: mod.title,
        number: `${mi + 1}.${li + 1}`,
        order: entries.length,
        lesson: lessonModules[ref] ?? null,
      };
      entries.push(entry);
      byRef.set(ref, entry);
    });
  });
}

export const allEntries: readonly Entry[] = entries;
export const availableEntries: readonly Entry[] = entries.filter((e) => e.lesson);
export const availableRefs: readonly string[] = availableEntries.map((e) => e.ref);

export const tracks: readonly TrackInfo[] = curriculum.map((t, index) => ({
  ...t,
  index,
  href: `/${t.id}/`,
}));

export function getTrack(id: string): TrackInfo | undefined {
  return tracks.find((t) => t.id === id);
}

export function getEntry(ref: string): Entry | undefined {
  return byRef.get(ref);
}

export function getLesson(track: string, slug: string): (Entry & { lesson: Lesson }) | undefined {
  const e = byRef.get(`${track}/${slug}`);
  return e?.lesson ? (e as Entry & { lesson: Lesson }) : undefined;
}

export function trackEntries(track: TrackId): Entry[] {
  return entries.filter((e) => e.track === track);
}

/** Previous and next *existing* lessons across the whole course (tracks are read in order). */
export function prevNext(ref: string): { prev?: Entry; next?: Entry } {
  const i = availableEntries.findIndex((e) => e.ref === ref);
  if (i < 0) return {};
  return { prev: availableEntries[i - 1], next: availableEntries[i + 1] };
}

export { refToHref, hrefToRef };

/** True when an internal link leads to a page that exists in this build. */
export const isLiveHref = makeIsLive(availableRefs);

export type Stats = { total: number; available: number; minutes: number };

function stats(list: readonly Entry[]): Stats {
  return {
    total: list.length,
    available: list.filter((e) => e.lesson).length,
    minutes: list.reduce((sum, e) => sum + (e.lesson?.minutes ?? 0), 0),
  };
}

export const courseStats: Stats = stats(entries);
export function trackStats(track: TrackId): Stats {
  return stats(trackEntries(track));
}

// ---------------------------------------------------------------------------------------------
// Serializable shapes for client components (sidebar, home roadmap, progress meters).

export type NavLesson = {
  ref: string;
  title: string;
  href: string;
  number: string;
  available: boolean;
  minutes?: number;
};
export type NavModule = { id: string; title: string; lessons: NavLesson[] };
export type NavTrack = { id: TrackId; title: string; short: string; href: string; modules: NavModule[] };

export const navTree: NavTrack[] = tracks.map((t) => ({
  id: t.id,
  title: t.title,
  short: t.short,
  href: t.href,
  modules: t.modules.map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessons.map((l) => {
      const e = byRef.get(`${t.id}/${l.slug}`)!;
      return {
        ref: e.ref,
        title: e.title,
        href: e.href,
        number: e.number,
        available: !!e.lesson,
        minutes: e.lesson?.minutes,
      };
    }),
  })),
}));

/** Refs grouped by track, for progress meters that only need counts. */
export const refsByTrack: Record<TrackId, string[]> = Object.fromEntries(
  tracks.map((t) => [t.id, trackEntries(t.id).map((e) => e.ref)]),
) as Record<TrackId, string[]>;

export const levelLabel: Record<Lesson['level'], string> = {
  core: 'Core',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};
