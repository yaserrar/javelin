import Link from 'next/link';
import { ArrowRight } from 'iconsax-react';
import { tracks } from '~/lib/content';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-[44rem] px-4 pt-20 pb-28 sm:px-8 sm:pt-28">
      <p className="text-accent font-mono text-xs tracking-wide">404</p>
      <h1 className="mt-3 font-serif text-[2.5rem] leading-[1.08] font-semibold tracking-[-0.02em] sm:text-[3.25rem]">
        This page isn&apos;t in the manual
      </h1>
      <p className="text-ink-2 mt-4 text-[1.125rem] leading-[1.6]">
        The link may be old, or the lesson may still be in preparation. Search with{' '}
        <kbd className="border-rule-strong rounded-xs border px-1 font-mono text-sm">/</kbd>, or pick a track:
      </p>
      <ul className="border-rule mt-8 border-t">
        {tracks.map((t) => (
          <li key={t.id} className="border-rule border-b">
            <Link href={t.href} className="group flex items-center gap-4 py-4">
              <span className="text-muted font-mono text-xs">{String(t.index + 1).padStart(2, '0')}</span>
              <span className="text-ink group-hover:text-accent font-serif text-xl font-semibold">
                {t.title}
              </span>
              <ArrowRight
                size={18}
                aria-hidden
                className="text-muted ml-auto transition-transform group-hover:translate-x-1"
              />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/"
        className="text-ink decoration-accent-rule hover:text-accent mt-8 inline-block text-sm font-medium underline underline-offset-4"
      >
        Back to the home page
      </Link>
    </main>
  );
}
