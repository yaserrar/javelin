import { Danger, InfoCircle, Judge, LampOn } from 'iconsax-react';
import type { CalloutBlock, CalloutKind } from '~/content/schema';
import { Rich } from '~/components/content/rich';
import { cn } from '~/lib/utils';

const KIND: Record<CalloutKind, { label: string; Icon: typeof Judge; tone: string }> = {
  principle: {
    label: 'Principle',
    Icon: Judge,
    tone: 'border-principle bg-principle-soft [--tone:var(--principle)]',
  },
  tip: { label: 'Tip', Icon: LampOn, tone: 'border-tip bg-tip-soft [--tone:var(--tip)]' },
  pitfall: { label: 'Pitfall', Icon: Danger, tone: 'border-pitfall bg-pitfall-soft [--tone:var(--pitfall)]' },
  note: { label: 'Note', Icon: InfoCircle, tone: 'border-note bg-note-soft [--tone:var(--note)]' },
};

export function Callout({ block }: { block: CalloutBlock }) {
  const { label, Icon, tone } = KIND[block.kind];
  return (
    <aside
      className={cn('my-7 max-w-[72ch] rounded-r-md border-l-2 py-4 pr-5 pl-4 sm:pl-5', tone)}
      aria-label={block.title ? `${label}: ${block.title}` : label}
      data-callout={block.kind}
    >
      <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-(--tone)">
        <Icon size={18} aria-hidden className="shrink-0" />
        <span data-speak className="tracking-[0.06em] uppercase">
          {label}
        </span>
        {block.title ? (
          <>
            <span aria-hidden className="font-normal opacity-60">
              ·
            </span>
            <span data-speak className="text-ink text-[0.9375rem] font-semibold tracking-normal normal-case">
              {block.title}
            </span>
          </>
        ) : null}
      </p>
      <p data-speak className="text-ink-2 mt-1.5 text-[0.9688rem] leading-[1.7]">
        <Rich text={block.text} />
      </p>
    </aside>
  );
}
