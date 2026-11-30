import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'iconsax-react';
import { Kbd } from '~/components/ui/kbd';
import { getTrack, type Entry } from '~/lib/content';

export function PrevNext({ prev, next }: { prev?: Entry; next?: Entry }) {
  return (
    <nav aria-label="Previous and next lesson" className="grid gap-3 sm:grid-cols-2" data-testid="prev-next">
      {prev ? <Card entry={prev} dir="prev" /> : <span className="hidden sm:block" />}
      {next ? <Card entry={next} dir="next" /> : null}
    </nav>
  );
}

function Card({ entry, dir }: { entry: Entry; dir: 'prev' | 'next' }) {
  const track = getTrack(entry.track)!;
  const isNext = dir === 'next';
  return (
    <Link
      href={entry.href}
      rel={isNext ? 'next' : 'prev'}
      data-testid={isNext ? 'next-lesson' : 'prev-lesson'}
      className={`group border-rule hover:border-ink/30 hover:bg-raised flex flex-col gap-1 rounded-md border px-4 py-3.5 transition-colors ${isNext ? 'sm:items-end sm:text-right' : ''}`}
    >
      <span className="text-muted flex items-center gap-1.5 text-[0.8125rem]">
        {isNext ? null : (
          <ArrowLeft size={15} aria-hidden className="transition-transform group-hover:-translate-x-0.5" />
        )}
        {isNext ? 'Next' : 'Previous'}
        <span className="hidden items-center gap-1 lg:flex" aria-hidden>
          <Kbd>{isNext ? 'j' : 'k'}</Kbd>
        </span>
        {isNext ? (
          <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </span>
      <span className="text-ink group-hover:text-accent font-serif text-[1.125rem] leading-snug font-semibold">
        {entry.title}
      </span>
      <span className="text-muted text-xs">
        {track.short} · {entry.moduleTitle}
      </span>
    </Link>
  );
}
