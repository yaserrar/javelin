'use client';

// "Edit & run" for Java snippets verified with `run`: the server-rendered block stays as it is
// until a reader opens the editor; CodeMirror is then loaded on demand and the program runs on the
// local runner (scripts/runner.mjs). Shown only where a runner can exist (see `runnerEnabled`).
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { CloseCircle, Edit2, Play, RotateLeft, TickCircle, Timer1, Warning2 } from 'iconsax-react';
import { CopyButton } from '~/components/content/copy-button';
import { Kbd } from '~/components/ui/kbd';
import type { EditorHandle } from '~/components/code/cm-editor';
import {
  checkRunner,
  loadEdit,
  RUNNER_COMMAND,
  runnerEnabled,
  runOnRunner,
  sameOutput,
  saveEdit,
  type RunnerProblem,
  type RunResult,
} from '~/lib/runner';
import { cn } from '~/lib/utils';

type Ctx = {
  id: string;
  code: string;
  file?: string;
  output?: string;
  name: string;
  editing: boolean;
  setEditing: (v: boolean) => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
};
const RunnableContext = createContext<Ctx | null>(null);

const noop = () => () => {};
function useEnabled() {
  return useSyncExternalStore(noop, runnerEnabled, () => false);
}
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function Runnable({
  id,
  code,
  file,
  output,
  name,
  children,
}: {
  id: string;
  code: string;
  file?: string;
  output?: string;
  name: string;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <RunnableContext.Provider value={{ id, code, file, output, name, editing, setEditing, buttonRef }}>
      {children}
    </RunnableContext.Provider>
  );
}

export function EditRunButton({ iconOnly }: { iconOnly?: boolean }) {
  const ctx = useContext(RunnableContext);
  const enabled = useEnabled();
  if (!ctx || !enabled) return null;
  const { editing, setEditing, name, buttonRef } = ctx;
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => setEditing(!editing)}
      aria-expanded={editing}
      aria-label={editing ? `Close editor for ${name}` : `Edit & run ${name}`}
      title={editing ? 'Back to the lesson code' : 'Edit this program and run it on your machine'}
      data-testid="edit-run"
      className={cn(
        'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-1.5 text-xs font-medium transition-colors',
        editing ? 'bg-ink text-paper hover:bg-ink/85' : 'text-ink-2 hover:bg-paper hover:text-ink',
      )}
    >
      {editing ? <CloseCircle size={16} aria-hidden /> : <Edit2 size={16} aria-hidden />}
      <span aria-hidden className={iconOnly ? 'hidden' : 'hidden sm:inline'}>
        {editing ? 'Close editor' : 'Edit & run'}
      </span>
    </button>
  );
}

export function RunnableBody({ children }: { children: React.ReactNode }) {
  const ctx = useContext(RunnableContext);
  if (!ctx?.editing) return <>{children}</>;
  return <EditorPanel ctx={ctx} />;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; result: RunResult; edited: boolean }
  | { kind: 'problem'; problem: RunnerProblem; message?: string };

function EditorPanel({ ctx }: { ctx: Ctx }) {
  const { id, code, file, output, name } = ctx;
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorHandle | null>(null);
  // Only rendered after a click (never on the server), so reading storage here is safe.
  const [initialDoc] = useState(() => loadEdit(id) ?? code);
  const doc = useRef(initialDoc);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [ready, setReady] = useState(false);
  const [edited, setEdited] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [java, setJava] = useState<string | null>(null);
  const mac = useSyncExternalStore(noop, isMac, () => true);

  const run = useCallback(async () => {
    setStatus({ kind: 'running' });
    const current = doc.current;
    const res = await runOnRunner(current, file);
    if (res.ok) setStatus({ kind: 'done', result: res.value, edited: current !== code });
    else setStatus({ kind: 'problem', problem: res.problem, message: res.message });
  }, [code, file]);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const check = useCallback(async () => {
    const res = await checkRunner();
    if (res.ok) {
      setJava(res.value.java);
      setStatus((s) => (s.kind === 'problem' ? { kind: 'idle' } : s));
    } else setStatus({ kind: 'problem', problem: res.problem, message: res.message });
  }, []);

  // Load CodeMirror on first open, restore saved edits, check the runner (user action only).
  useEffect(() => {
    let cancelled = false;
    import('~/components/code/cm-editor').then(({ mountEditor }) => {
      if (cancelled || !host.current) return;
      editor.current = mountEditor(host.current, {
        doc: doc.current,
        label: `Java editor: ${name}`,
        onRun: () => runRef.current(),
        onChange: (text) => {
          doc.current = text;
          setEdited(text !== code);
          clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(() => saveEdit(id, text === code ? null : text), 250);
        },
      });
      setReady(true);
      setEdited(doc.current !== code);
      editor.current.focus();
      check();
    });
    return () => {
      cancelled = true;
      clearTimeout(saveTimer.current);
      if (doc.current !== code) saveEdit(id, doc.current);
      editor.current?.destroy();
      editor.current = null;
    };
  }, [id, code, name, check]);

  function reset() {
    editor.current?.setDoc(code);
    doc.current = code;
    saveEdit(id, null);
    setEdited(false);
    setStatus((s) => (s.kind === 'problem' ? s : { kind: 'idle' }));
    editor.current?.focus();
  }

  return (
    <div data-editor-panel>
      <div className="border-rule relative border-b" data-editor>
        {!ready ? (
          <pre
            aria-hidden
            className="text-ink-2 overflow-hidden py-3 pl-14 font-mono text-[0.8125rem] leading-[1.7] opacity-60"
          >
            {initialDoc}
          </pre>
        ) : null}
        <div ref={host} />
      </div>

      <div className="border-rule bg-code-bar flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <button
          type="button"
          onClick={run}
          disabled={status.kind === 'running'}
          data-testid="run-code"
          aria-keyshortcuts="Meta+Enter Control+Enter"
          className="bg-ink text-paper hover:bg-ink/85 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm pr-2 pl-2.5 text-[0.8125rem] font-medium transition-colors disabled:cursor-wait disabled:opacity-70"
        >
          <Play size={15} aria-hidden />
          {status.kind === 'running' ? 'Running…' : 'Run'}
          <span aria-hidden className="ml-1 hidden sm:inline-flex">
            <Kbd className="border-paper/25 bg-paper/10 text-paper/80 shadow-none">
              {mac ? '⌘↵' : 'Ctrl ↵'}
            </Kbd>
          </span>
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={!edited}
          data-testid="reset-code"
          className="border-rule-strong text-ink-2 hover:border-ink/40 hover:text-ink disabled:hover:border-rule-strong inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 text-[0.8125rem] font-medium transition-colors disabled:cursor-default disabled:opacity-50"
        >
          <RotateLeft size={15} aria-hidden />
          Reset
        </button>
        <span className="text-muted ml-auto text-xs" data-testid="edit-state">
          {edited ? 'Edited · kept in this browser' : 'Original code'}
        </span>
      </div>

      <RunOutput status={status} output={output} java={java} onCheck={check} />
    </div>
  );
}

function RunOutput({
  status,
  output,
  java,
  onCheck,
}: {
  status: Status;
  output?: string;
  java: string | null;
  onCheck: () => void;
}) {
  return (
    <div className="bg-code-bar" data-run-output aria-live="polite" aria-busy={status.kind === 'running'}>
      {status.kind === 'idle' ? (
        <p className="text-muted px-4 py-3 text-[0.8125rem]">
          Press Run to compile and run this program on your machine
          {java ? (
            <span className="text-muted">
              {' '}
              ({java.replace(/^openjdk version /, 'Java ').replace(/"/g, '')})
            </span>
          ) : null}
          .
        </p>
      ) : null}

      {status.kind === 'running' ? (
        <p className="text-muted flex items-center gap-2 px-4 py-3 text-[0.8125rem]" role="status">
          <span aria-hidden className="bg-accent size-1.5 animate-pulse rounded-full" />
          Compiling and running…
        </p>
      ) : null}

      {status.kind === 'problem' ? <RunnerProblemNotice status={status} onCheck={onCheck} /> : null}

      {status.kind === 'done' ? (
        <RunResultView result={status.result} edited={status.edited} expected={output} />
      ) : null}
    </div>
  );
}

function RunResultView({
  result,
  edited,
  expected,
}: {
  result: RunResult;
  edited: boolean;
  expected?: string;
}) {
  const matches =
    !edited &&
    expected !== undefined &&
    result.exitCode === 0 &&
    !result.timedOut &&
    sameOutput(result.stdout, expected);
  const ok = result.exitCode === 0 && !result.timedOut;
  const seconds =
    result.durationMs >= 1000 ? `${(result.durationMs / 1000).toFixed(1)} s` : `${result.durationMs} ms`;
  return (
    <div data-run-result data-exit={result.exitCode} data-timed-out={result.timedOut || undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-2.5 text-[0.6875rem] font-medium tracking-[0.08em] uppercase">
        <span className="text-muted">Output</span>
        {result.timedOut ? (
          <span
            className="text-bad inline-flex items-center gap-1 tracking-normal normal-case"
            data-testid="run-timeout"
          >
            <Timer1 size={13} aria-hidden />
            Timed out after {Math.round((result.limitMs ?? 10_000) / 1000)} s
          </span>
        ) : (
          <span
            className={cn('font-mono tracking-normal normal-case', ok ? 'text-ok' : 'text-bad')}
            data-testid="run-exit"
          >
            exit {result.exitCode}
          </span>
        )}
        <span className="text-muted num font-mono tracking-normal normal-case">{seconds}</span>
        {matches ? (
          <span
            className="text-ok inline-flex items-center gap-1 tracking-normal normal-case"
            data-testid="run-matches"
          >
            <TickCircle size={13} aria-hidden />
            Matches the verified output
          </span>
        ) : null}
      </div>
      {result.stdout ? (
        <div className="scroll-x" tabIndex={0} role="group" aria-label="Standard output">
          <pre
            className="text-ink-2 w-max min-w-full px-4 pt-1 pb-3 font-mono text-[0.8125rem] leading-[1.7]"
            data-testid="run-stdout"
          >
            {result.stdout.replace(/\s+$/, '')}
          </pre>
        </div>
      ) : null}
      {result.stderr ? (
        <div className="border-bad/25 bg-bad-soft border-t">
          <p className="text-bad flex items-center gap-1.5 px-4 pt-2.5 text-[0.6875rem] font-medium tracking-[0.08em] uppercase">
            <Warning2 size={13} aria-hidden />
            {ok ? 'Standard error' : 'Errors'}
          </p>
          <div className="scroll-x" tabIndex={0} role="group" aria-label="Errors">
            <pre
              className="text-bad w-max min-w-full px-4 pt-1 pb-3 font-mono text-[0.78rem] leading-[1.65]"
              data-testid="run-stderr"
            >
              {result.stderr.replace(/\s+$/, '')}
            </pre>
          </div>
        </div>
      ) : null}
      {!result.stdout && !result.stderr ? (
        <p className="text-muted px-4 pt-1 pb-3 text-[0.8125rem]">(no output)</p>
      ) : null}
    </div>
  );
}

function RunnerProblemNotice({
  status,
  onCheck,
}: {
  status: Extract<Status, { kind: 'problem' }>;
  onCheck: () => void;
}) {
  if (status.problem === 'busy' || status.problem === 'failed') {
    return (
      <p className="text-bad px-4 py-3 text-[0.8125rem]" data-testid="runner-problem">
        {status.problem === 'busy'
          ? 'The runner is busy. Try again in a moment.'
          : `The runner answered: ${status.message ?? 'an error'}.`}
      </p>
    );
  }
  return (
    <div className="px-4 py-3.5" data-testid="runner-offline">
      <p className="text-ink text-[0.875rem] font-medium">The local Java runner isn&apos;t running.</p>
      <p className="text-ink-2 mt-1 max-w-[62ch] text-[0.8125rem] leading-relaxed">
        Edit &amp; run compiles and runs the program on your machine with your JDK. Start the runner in a
        terminal, in the project folder, then run again:
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="border-rule-strong bg-paper inline-flex h-8 max-w-full items-center gap-1 rounded-sm border pr-0.5 pl-2.5">
          <code className="text-ink truncate font-mono text-[0.8125rem]">{RUNNER_COMMAND}</code>
          <CopyButton code={RUNNER_COMMAND} label="Copy the command" iconOnly />
        </span>
        <button
          type="button"
          onClick={onCheck}
          className="text-ink-2 hover:text-ink decoration-rule-strong inline-flex h-8 cursor-pointer items-center rounded-sm px-2 text-[0.8125rem] font-medium underline underline-offset-3"
        >
          Check again
        </button>
      </div>
      <p className="text-muted mt-2 text-xs leading-relaxed">
        Already running? It only accepts this page if{' '}
        <code className="font-mono">{typeof window !== 'undefined' ? window.location.origin : ''}</code> is in{' '}
        <code className="font-mono">RUNNER_ORIGINS</code>.
      </p>
    </div>
  );
}
