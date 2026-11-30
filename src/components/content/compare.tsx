// TypeScript/NestJS ↔ Java/Spring, side by side when the column is wide enough to read both,
// stacked (with clear labels) otherwise. The breakpoint is a container query on the block itself,
// so it follows the space the block really has, whatever the sidebars do.
import { ArrowRight, ArrowSwapHorizontal } from 'iconsax-react';
import type { CompareBlock } from '~/content/schema';
import { CodeBlock } from '~/components/content/code-block';
import { Rich } from '~/components/content/rich';

export function Compare({ block }: { block: CompareBlock }) {
  const { left, right } = block;
  return (
    <div className="@container my-8" data-compare>
      {block.title ? (
        <p className="text-ink mb-3 flex items-start gap-2 text-[0.9375rem] font-medium">
          <ArrowSwapHorizontal size={17} aria-hidden className="text-accent shrink-0 translate-y-[0.2rem]" />
          <span data-speak>
            <Rich text={block.title} />
          </span>
        </p>
      ) : null}
      <div
        className="relative grid grid-cols-1 gap-3 @min-[46rem]:grid-cols-2 @min-[46rem]:gap-4"
        data-compare-panes
      >
        <CodeBlock code={left} label={left.label} pane="left" />
        <span
          aria-hidden
          className="border-rule bg-paper text-muted absolute top-2.5 left-1/2 z-10 hidden size-5 -translate-x-1/2 items-center justify-center rounded-full border @min-[46rem]:flex"
        >
          <ArrowRight size={12} />
        </span>
        <CodeBlock code={right} label={right.label} pane="right" />
      </div>
      {block.note ? (
        <p data-speak className="text-ink-2 mt-3 max-w-[68ch] text-[0.9375rem] leading-relaxed">
          <Rich text={block.note} />
        </p>
      ) : null}
    </div>
  );
}
