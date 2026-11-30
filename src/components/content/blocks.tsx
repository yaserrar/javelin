// Renders a section's blocks. Prose is held to a reading measure; code, compare blocks and tables
// use the full column.
import type { Block } from '~/content/schema';
import { Callout } from '~/components/content/callout';
import { CodeBlock } from '~/components/content/code-block';
import { Compare } from '~/components/content/compare';
import { Rich } from '~/components/content/rich';

export function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, i) => {
    switch (block.type) {
      case 'p':
        return (
          <p key={i} data-speak className="my-5 max-w-[70ch] text-[1.0625rem] leading-[1.75]">
            <Rich text={block.text} />
          </p>
        );
      case 'code':
        return <CodeBlock key={i} code={block} className="my-7" />;
      case 'compare':
        return <Compare key={i} block={block} />;
      case 'callout':
        return <Callout key={i} block={block} />;
      case 'list': {
        const Tag = block.ordered ? 'ol' : 'ul';
        return (
          <Tag
            key={i}
            className={
              block.ordered
                ? 'marker:text-muted my-5 max-w-[68ch] list-decimal space-y-2 pl-6 text-[1.0625rem] leading-[1.7] marker:font-mono marker:text-[0.85em]'
                : 'my-5 max-w-[68ch] space-y-2 text-[1.0625rem] leading-[1.7]'
            }
          >
            {block.items.map((item, j) =>
              block.ordered ? (
                <li key={j} data-speak className="pl-1.5">
                  <Rich text={item} />
                </li>
              ) : (
                <li key={j} data-speak className="relative pl-6">
                  <span aria-hidden className="bg-faint absolute top-[0.8em] left-1.5 h-px w-2.5" />
                  <Rich text={item} />
                </li>
              ),
            )}
          </Tag>
        );
      }
      case 'table':
        return (
          <figure key={i} className="my-7">
            <div
              className="scroll-x border-rule rounded-md border"
              tabIndex={0}
              role="group"
              aria-label="Table"
            >
              <table
                style={{ minWidth: `${block.head.length * 10.5}rem` }}
                className="w-full border-collapse text-left text-[0.9375rem] leading-normal"
              >
                <thead className="bg-sunken/60">
                  <tr>
                    {block.head.map((h, j) => (
                      <th
                        data-speak
                        key={j}
                        scope="col"
                        className="border-rule text-ink border-b px-4 py-2.5 align-bottom font-semibold"
                      >
                        <Rich text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r} className="border-rule border-b last:border-0">
                      {row.map((cell, c) => (
                        <td key={c} data-speak className="text-ink-2 px-4 py-3 align-top">
                          <Rich text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {block.caption ? (
              <figcaption data-speak className="text-muted mt-2 text-sm">
                <Rich text={block.caption} />
              </figcaption>
            ) : null}
          </figure>
        );
    }
  });
}
