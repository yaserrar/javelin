import { cn } from '~/lib/utils';

/** The javelin: a shaft and a leaf-shaped head, rising to the right. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn('size-5', className)}>
      <path d="M3.25 20.75 15.6 8.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path
        d="M21 3 18.9 7.4 15.6 8.4 16.6 5.1Z"
        fill="var(--accent)"
        stroke="var(--accent)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="m5.6 16.2 2.2 2.2M7.1 14.7l2.2 2.2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity=".55"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('text-ink inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="font-serif text-[1.3125rem] leading-none font-semibold tracking-[-0.01em]">
        Javelin
      </span>
    </span>
  );
}
