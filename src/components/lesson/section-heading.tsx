import { Link21 } from 'iconsax-react';
import { ListenSectionButton } from '~/components/listen/listen-buttons';
import { cn } from '~/lib/utils';

/**
 * An h2 with an anchor: the heading text links to itself, a link icon shows on hover. With
 * `listen`, a "Listen" button sits beside it (outside the h2, so the heading's name stays clean).
 */
export function SectionHeading({
  id,
  children,
  number,
  className,
  listen,
}: {
  id: string;
  children: React.ReactNode;
  number?: string;
  className?: string;
  listen?: { title: string; lessonTitle: string };
}) {
  return (
    <div className={cn('group mt-16 mb-5 flex items-start gap-1', className)}>
      <h2 id={id} className="font-serif text-[1.75rem] leading-[1.2] font-semibold tracking-[-0.01em] sm:text-[2rem]">
        <a href={`#${id}`} className="decoration-accent-rule relative inline underline-offset-4 hover:underline">
          {number ? (
            <span
              aria-hidden
              className="text-accent num mr-3 align-[0.35em] font-mono text-[0.8125rem] font-normal tracking-normal"
            >
              {number}
            </span>
          ) : null}
          <span data-speak>{children}</span>
          <Link21
            size={18}
            aria-hidden
            className="text-muted ml-2 inline-block align-middle opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          />
        </a>
      </h2>
      {listen ? (
        <span className="flex h-[calc(1.2*1.75rem)] items-center sm:h-[calc(1.2*2rem)]">
          <ListenSectionButton id={id} title={listen.title} lessonTitle={listen.lessonTitle} />
        </span>
      ) : null}
    </div>
  );
}
