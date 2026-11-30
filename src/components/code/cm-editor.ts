// CodeMirror 6, loaded only when a reader opens "Edit & run". Colours come from CSS variables
// (`--tok-*` in globals.css), which mirror the build-time Shiki themes, so the editor follows the
// light/dark theme without being reconfigured.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { java } from '@codemirror/lang-java';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { EditorState, Prec } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

const highlight = HighlightStyle.define([
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--tok-comment)', fontStyle: 'italic' },
  {
    tag: [
      t.keyword,
      t.controlKeyword,
      t.definitionKeyword,
      t.moduleKeyword,
      t.modifier,
      t.operatorKeyword,
      t.self,
      t.standard(t.typeName),
    ],
    color: 'var(--tok-keyword)',
  },
  { tag: [t.string, t.character], color: 'var(--tok-string)' },
  { tag: [t.number, t.integer, t.float, t.bool, t.null], color: 'var(--tok-number)' },
  { tag: [t.typeName, t.className], color: 'var(--tok-type)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--tok-func)' },
  { tag: [t.annotation, t.meta], color: 'var(--tok-annotation)' },
  {
    tag: [t.punctuation, t.separator, t.paren, t.brace, t.squareBracket, t.operator, t.derefOperator],
    color: 'var(--tok-punct)',
  },
]);

const theme = EditorView.theme({
  '&': {
    backgroundColor: 'var(--code-bg)',
    color: 'var(--tok-fg)',
    fontSize: '0.8125rem',
    maxHeight: '34rem',
  },
  '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '-2px' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.7', overflow: 'auto' },
  '.cm-content': { padding: '12px 0', caretColor: 'var(--accent)', fontVariantLigatures: 'none' },
  '.cm-line': { padding: '0 1.25rem 0 0.75rem' },
  '.cm-gutters': {
    backgroundColor: 'var(--code-bg)',
    color: 'var(--muted)',
    border: 'none',
    paddingLeft: '0.5rem',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '1.75rem', padding: '0 0.25rem 0 0' },
  '.cm-activeLine': { backgroundColor: 'var(--code-active)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--ink)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--code-selection) !important',
  },
  '.cm-matchingBracket': { backgroundColor: 'var(--code-hl)', outline: '1px solid var(--code-hl-bar)' },
});

export type EditorHandle = { setDoc: (text: string) => void; focus: () => void; destroy: () => void };

export function mountEditor(
  parent: HTMLElement,
  opts: { doc: string; label: string; onChange: (doc: string) => void; onRun: () => void },
): EditorHandle {
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: opts.doc,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        indentOnInput(),
        bracketMatching(),
        java(),
        syntaxHighlighting(highlight),
        theme,
        EditorState.tabSize.of(4),
        Prec.highest(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                opts.onRun();
                return true;
              },
            },
          ]),
        ),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.contentAttributes.of({
          'aria-label': opts.label,
          // axe doesn't count a bare contenteditable as focusable for the scrolling container.
          tabindex: '0',
          spellcheck: 'false',
          autocorrect: 'off',
          autocapitalize: 'off',
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) opts.onChange(u.state.doc.toString());
        }),
      ],
    }),
  });
  return {
    setDoc: (text) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }),
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
