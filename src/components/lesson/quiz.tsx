'use client';

import { useState } from 'react';
import { CloseCircle, Refresh, TickCircle } from 'iconsax-react';
import { recordQuiz, useHydrated, useProgress } from '~/lib/progress';
import { cn } from '~/lib/utils';

export type QuizItemView = {
  q: React.ReactNode;
  options: React.ReactNode[];
  answer: number;
  explain: React.ReactNode;
  code?: React.ReactNode;
};

export function Quiz({ lessonRef, items }: { lessonRef: string; items: QuizItemView[] }) {
  const [selected, setSelected] = useState<(number | null)[]>(() => items.map(() => null));
  const [checked, setChecked] = useState<boolean[]>(() => items.map(() => false));
  const [round, setRound] = useState(0);
  const progress = useProgress();
  const hydrated = useHydrated();
  const best = hydrated ? progress.quiz[lessonRef] : undefined;

  const doneCount = checked.filter(Boolean).length;
  const correct = items.filter((q, i) => checked[i] && selected[i] === q.answer).length;
  const finished = doneCount === items.length;

  function check(i: number) {
    const nextChecked = checked.map((c, j) => (j === i ? true : c));
    setChecked(nextChecked);
    if (nextChecked.every(Boolean)) {
      const score = items.filter((q, j) => selected[j] === q.answer).length;
      recordQuiz(lessonRef, score, items.length);
    }
  }

  function retry() {
    setSelected(items.map(() => null));
    setChecked(items.map(() => false));
    setRound((r) => r + 1);
  }

  return (
    <div data-testid="quiz">
      <ol className="space-y-5">
        {items.map((item, i) => {
          const isChecked = checked[i];
          const isRight = isChecked && selected[i] === item.answer;
          const name = `quiz-${round}-${i}`;
          return (
            <li
              key={`${round}-${i}`}
              className="border-rule bg-raised rounded-md border p-4 sm:p-5"
              data-quiz-question
            >
              <fieldset className="min-w-0">
                <legend className="text-ink flex gap-3 text-[1.0625rem] leading-snug font-medium">
                  <span className="text-muted num mt-0.5 shrink-0 font-mono text-xs font-normal">
                    {i + 1}/{items.length}
                  </span>
                  <span data-speak>{item.q}</span>
                </legend>
                {item.code ? <div className="mt-4">{item.code}</div> : null}
                <div
                  role="radiogroup"
                  aria-label={`Answers to question ${i + 1}`}
                  className="mt-4 grid gap-2"
                >
                  {item.options.map((opt, j) => {
                    const chosen = selected[i] === j;
                    const state = !isChecked
                      ? chosen
                        ? 'chosen'
                        : 'idle'
                      : j === item.answer
                        ? 'right'
                        : chosen
                          ? 'wrong'
                          : 'idle';
                    return (
                      <label
                        key={j}
                        data-state={state}
                        className={cn(
                          'has-[:focus-visible]:outline-accent relative flex items-start gap-3 rounded-sm border px-3.5 py-2.5 text-[0.9688rem] leading-snug transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
                          !isChecked && 'hover:border-ink/30 cursor-pointer',
                          state === 'idle' && 'border-rule bg-paper text-ink-2',
                          state === 'chosen' && 'border-ink/60 bg-paper text-ink',
                          state === 'right' && 'border-ok/50 bg-ok-soft text-ink',
                          state === 'wrong' && 'border-bad/50 bg-bad-soft text-ink',
                        )}
                      >
                        <input
                          type="radio"
                          name={name}
                          value={j}
                          checked={chosen}
                          disabled={isChecked}
                          onChange={() => setSelected((s) => s.map((v, k) => (k === i ? j : v)))}
                          className="sr-only"
                        />
                        <span
                          aria-hidden
                          className={cn(
                            'mt-[0.2rem] flex size-4 shrink-0 items-center justify-center rounded-full border',
                            state === 'chosen' ? 'border-ink' : 'border-rule-strong',
                            state === 'right' && 'border-transparent',
                            state === 'wrong' && 'border-transparent',
                          )}
                        >
                          {state === 'chosen' ? <span className="bg-ink size-2 rounded-full" /> : null}
                          {state === 'right' ? <TickCircle size={18} className="text-ok" /> : null}
                          {state === 'wrong' ? <CloseCircle size={18} className="text-bad" /> : null}
                        </span>
                        <span data-speak className="min-w-0 flex-1">
                          {opt}
                        </span>
                        {state === 'right' ? <span className="sr-only"> (correct answer)</span> : null}
                        {state === 'wrong' ? (
                          <span className="sr-only"> (your answer, incorrect)</span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div className="mt-4 flex min-h-9 flex-wrap items-center gap-3" aria-live="polite">
                {!isChecked ? (
                  <button
                    type="button"
                    disabled={selected[i] === null}
                    onClick={() => check(i)}
                    className="bg-ink text-paper hover:bg-ink/85 disabled:bg-sunken disabled:text-muted inline-flex h-9 cursor-pointer items-center rounded-sm px-4 text-[0.8125rem] font-medium transition-colors disabled:cursor-not-allowed"
                  >
                    Check answer
                  </button>
                ) : (
                  <div className="w-full" data-quiz-feedback={isRight ? 'right' : 'wrong'}>
                    <p
                      className={cn(
                        'flex items-center gap-2 text-sm font-semibold',
                        isRight ? 'text-ok' : 'text-bad',
                      )}
                    >
                      {isRight ? <TickCircle size={17} aria-hidden /> : <CloseCircle size={17} aria-hidden />}
                      {isRight ? 'Correct' : 'Not quite'}
                    </p>
                    <p data-speak className="text-ink-2 mt-1.5 max-w-[68ch] text-[0.9688rem] leading-[1.7]">
                      {item.explain}
                    </p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div
        className="border-rule mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md border px-4 py-3.5 sm:px-5"
        data-testid="quiz-score"
        aria-live="polite"
      >
        <div className="flex items-baseline gap-2">
          <span className="text-muted text-sm">Score</span>
          <span className="text-ink num font-serif text-2xl leading-none font-semibold">
            {correct}
            <span className="text-muted">/{items.length}</span>
          </span>
        </div>
        <span className="text-muted text-sm">
          {finished
            ? correct === items.length
              ? 'All correct. Well done.'
              : `${items.length - correct} to review: read the explanations above.`
            : `${doneCount} of ${items.length} checked`}
        </span>
        {best ? (
          <span className="text-muted text-sm" data-testid="quiz-best">
            Best:{' '}
            <span className="text-ink num font-medium">
              {best.best}/{best.total}
            </span>
          </span>
        ) : null}
        {doneCount > 0 ? (
          <button
            type="button"
            onClick={retry}
            className="border-rule-strong text-ink hover:border-ink/40 ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-sm border px-3 text-[0.8125rem] font-medium transition-colors"
          >
            <Refresh size={16} aria-hidden />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}
