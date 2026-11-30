'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowDown2, Headphone, Next, Pause, Play, Previous, Stop } from 'iconsax-react';
import {
  next,
  previous,
  RATES,
  restoreFocus,
  setRate,
  setVoice,
  stop,
  togglePlay,
  useListen,
  type ListenState,
} from '~/lib/listen';
import { cn } from '~/lib/utils';

export function PlayerBar() {
  const st = useListen();
  if (st.status === 'idle') return null;
  return <Player st={st} />;
}

function Player({ st }: { st: ListenState }) {
  const ref = useRef<HTMLElement>(null);
  const playing = st.status === 'playing';

  // Keep the end of the page readable above the bar.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => (document.body.style.paddingBottom = `${el.offsetHeight + 24}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, []);

  // If the reading ends while focus is in the bar, don't leave focus on a removed element.
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el?.contains(document.activeElement)) restoreFocus();
    };
  }, []);

  return (
    <section
      ref={ref}
      aria-label="Read aloud"
      data-listen-player
      data-testid="listen-player"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stop();
        }
      }}
      className="fixed inset-x-2 bottom-2 z-40 mx-auto max-w-[46rem] rounded-lg border border-rule-strong bg-raised px-2.5 py-2 shadow-pop animate-in fade-in-0 slide-in-from-bottom-3 sm:inset-x-4 sm:bottom-4 sm:px-3"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 [grid-template-areas:'controls_title_stop'_'settings_settings_settings'] sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-3 sm:[grid-template-areas:'controls_title_settings_stop']">
        <div className="flex items-center gap-0.5 [grid-area:controls]">
          <IconButton label="Previous sentence" onClick={previous} disabled={st.index === 0} testId="listen-prev">
            <Previous size={18} aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Resume'}
            aria-keyshortcuts="l"
            title={playing ? 'Pause (L)' : 'Resume (L)'}
            data-testid="listen-toggle"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full bg-ink text-paper transition-colors hover:bg-ink/85"
          >
            {playing ? <Pause size={19} aria-hidden /> : <Play size={19} aria-hidden />}
          </button>
          <IconButton
            label="Next sentence"
            onClick={next}
            disabled={st.index >= st.total - 1}
            testId="listen-next"
          >
            <Next size={18} aria-hidden />
          </IconButton>
        </div>

        <div className="min-w-0 [grid-area:title]">
          <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-muted uppercase">
            <Headphone size={13} aria-hidden className={cn(playing ? 'text-accent' : 'text-muted')} />
            {playing ? 'Reading' : 'Paused'}
            <span className="font-mono font-normal tracking-normal normal-case num" data-testid="listen-position">
              {st.index + 1}/{st.total}
            </span>
          </p>
          <p className="truncate text-[0.875rem] leading-snug font-medium text-ink" data-testid="listen-title">
            {st.title}
            {st.subtitle ? <span className="font-normal text-muted"> · {st.subtitle}</span> : null}
          </p>
        </div>

        <div className="flex min-w-0 items-center gap-2 [grid-area:settings]">
          <Select
            label="Reading speed"
            value={String(st.rate)}
            onChange={(v) => setRate(Number(v))}
            options={RATES.map((r) => ({ value: String(r), label: `${r}×` }))}
            className="w-[5.25rem] shrink-0"
            testId="listen-rate"
          />
          {st.voices.length ? (
            <Select
              label="Voice"
              value={st.voiceURI ?? ''}
              onChange={setVoice}
              options={st.voices.map((v) => ({ value: v.uri, label: `${v.name} · ${v.lang}` }))}
              className="min-w-0 flex-1 sm:w-[11rem] sm:flex-none"
              testId="listen-voice"
            />
          ) : null}
        </div>

        <IconButton
          label="Stop reading"
          title="Stop (Esc)"
          onClick={() => {
            stop();
            restoreFocus();
          }}
          testId="listen-stop"
          className="[grid-area:stop]"
        >
          <Stop size={18} aria-hidden />
        </IconButton>
      </div>
    </section>
  );
}

function IconButton({
  label,
  title,
  onClick,
  disabled,
  children,
  testId,
  className,
}: {
  label: string;
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  testId: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title ?? label}
      data-testid={testId}
      className={cn(
        'inline-flex size-9 cursor-pointer items-center justify-center rounded-sm text-ink-2 transition-colors hover:bg-sunken hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent',
        className,
      )}
    >
      {children}
    </button>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  className,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  testId: string;
}) {
  return (
    <label className={cn('relative inline-flex h-9 items-center', className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="h-9 w-full cursor-pointer appearance-none truncate rounded-sm border border-rule-strong bg-paper pr-7 pl-2.5 text-[0.8125rem] text-ink-2 transition-colors hover:border-ink/40"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ArrowDown2 size={13} aria-hidden className="pointer-events-none absolute right-2.5 text-muted" />
    </label>
  );
}
