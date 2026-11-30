// A highlighted code block (spec §4): filename tab, language, verification badge, copy button,
// highlighted lines, and an output panel. Server component: highlighting happens at build time.
import { TickCircle, DocumentCode } from 'iconsax-react';
import type { Code } from '~/content/schema';
import { EditRunButton, Runnable, RunnableBody } from '~/components/code/runnable';
import { CopyButton } from '~/components/content/copy-button';
import { Rich } from '~/components/content/rich';
import { langLabel, tokenize } from '~/lib/highlight';
import { SITE } from '~/lib/content';
import { snippetId } from '~/lib/runner';
import { cn } from '~/lib/utils';

export function verifyBadge(code: Code): { label: string; verified: boolean } | null {
  if (code.lang !== 'java') return null;
  switch (code.verify) {
    case 'run':
    case 'compile':
      return { label: `Compiles · ${SITE.java}`, verified: true };
    case 'spring':
      return { label: `Compiles · ${SITE.boot}`, verified: true };
    case 'fragment':
      return { label: 'Excerpt', verified: false };
  }
}

type Props = {
  code: Code;
  /** Pane label in a compare block ("TypeScript", "Spring Boot"); replaces the language label. */
  label?: string;
  /** Visual role inside a compare block. */
  pane?: 'left' | 'right';
  className?: string;
};

export async function CodeBlock({ code, label, pane, className }: Props) {
  const lines = await tokenize(code.code, code.lang, code.file);
  const hl = new Set(code.highlight ?? []);
  const badge = verifyBadge(code);
  const lang = langLabel[code.lang];
  const numbered = lines.length > 3;
  const verifiedRun = code.lang === 'java' && code.verify === 'run';

  const body = (
    <>
      <div
        className="scroll-x flex-1"
        tabIndex={0}
        role="group"
        aria-label={code.file ?? `${label ?? lang} code`}
      >
        <pre className="w-max min-w-full py-3 text-[0.8125rem] leading-[1.7]">
          <code className="code-lines block" data-numbers={numbered || undefined}>
            {lines.map((tokens, i) => (
              <span key={i} className="code-line" data-hl={hl.has(i + 1) || undefined}>
                {tokens.map((t, j) => (
                  <span key={j} style={t.style}>
                    {t.content}
                  </span>
                ))}
              </span>
            ))}
          </code>
        </pre>
      </div>
      {code.output !== undefined ? (
        <div className="border-rule bg-code-bar border-t" data-output>
          <div className="text-muted flex items-center gap-1.5 px-4 pt-2.5 text-[0.6875rem] font-medium tracking-[0.08em] uppercase">
            {verifiedRun ? (
              <>
                Output <span aria-hidden>·</span> <span className="text-ok">verified</span>
              </>
            ) : (
              'Example output'
            )}
          </div>
          <div className="scroll-x" tabIndex={0} role="group" aria-label="Program output">
            <pre className="text-ink-2 w-max min-w-full px-4 pt-1 pb-3 font-mono text-[0.8125rem] leading-[1.7]">
              {code.output.replace(/\s+$/, '')}
            </pre>
          </div>
        </div>
      ) : null}
    </>
  );

  const figure = (
    <figure
      className={cn('border-rule bg-code flex min-w-0 flex-col overflow-hidden rounded-md border', className)}
      data-code-block
      data-verify={code.lang === 'java' ? code.verify : undefined}
    >
      <figcaption className="border-rule bg-code-bar flex min-h-10 items-center gap-3 border-b pr-1.5 pl-3 text-[0.8125rem]">
        {label ? (
          <span className={cn('shrink-0 font-medium', pane === 'left' ? 'text-muted' : 'text-ink')}>
            {label}
          </span>
        ) : null}
        {code.file ? (
          <span className="text-ink-2 flex min-w-0 items-center gap-1.5 font-mono text-[0.78rem]">
            {!label && <DocumentCode size={15} aria-hidden className="text-muted shrink-0" />}
            <span className="truncate">{code.file}</span>
          </span>
        ) : null}
        {!label && !code.file ? <span className="text-muted">{lang}</span> : null}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {code.file && !label ? <span className="text-muted hidden sm:inline">{lang}</span> : null}
          {badge ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-xs whitespace-nowrap',
                badge.verified ? 'text-ok' : 'text-muted',
              )}
              title={
                badge.verified
                  ? 'Checked by the build: this snippet is compiled on every change'
                  : 'An excerpt of a larger file: not compiled on its own'
              }
            >
              {badge.verified ? <TickCircle size={14} aria-hidden /> : null}
              <span className={cn(badge.verified && 'max-sm:sr-only')}>{badge.label}</span>
            </span>
          ) : null}
          {verifiedRun ? <EditRunButton iconOnly={!!pane} /> : null}
          <CopyButton
            code={code.code}
            label={code.file ? `Copy ${code.file}` : 'Copy code'}
            iconOnly={!!pane}
          />
        </span>
      </figcaption>
      {verifiedRun ? <RunnableBody>{body}</RunnableBody> : body}
      {code.caption ? (
        <p
          data-speak
          className="border-rule bg-paper text-muted border-t px-4 py-2.5 text-sm leading-relaxed"
        >
          <Rich text={code.caption} />
        </p>
      ) : null}
    </figure>
  );

  if (!verifiedRun) return figure;
  const name = code.file ?? `${label ?? lang} program`;
  return (
    <Runnable
      id={snippetId(code.code, code.file)}
      code={code.code}
      file={code.file}
      output={code.output}
      name={name}
    >
      {figure}
    </Runnable>
  );
}
