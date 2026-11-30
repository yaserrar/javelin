// Reading the lesson from the rendered DOM. Renderers mark every speakable element with
// `data-speak` (paragraphs, list items, callout titles and text, table cells, compare titles and
// notes, code captions, headings); code, code panes and output panels are never marked, so they
// are never read. Each sentence keeps a DOM `Range`, so the sentence being spoken can be
// highlighted with the CSS Custom Highlight API without touching the DOM.
import { cleanForSpeech, splitSentences } from '~/lib/speech-text';

export type Sentence = { text: string; range: Range | null };

type Piece = { node: Text; start: number; end: number; from: number };

/** Text nodes that are not read: screen-reader-only notes, decorative or hidden parts. */
function isSkipped(node: Node, root: Element): boolean {
  for (let el = node.parentElement; el && el !== root.parentElement; el = el.parentElement) {
    if (el.matches('.sr-only, [aria-hidden="true"], svg, [data-speak-skip]')) return true;
  }
  return false;
}

/** The text of `el` (optionally clipped to `clip`) and where each character comes from. */
function textMap(el: Element, clip?: Range): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = '';
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (!n.data || isSkipped(n, el)) continue;
    let start = 0;
    let end = n.data.length;
    if (clip) {
      if (!clip.intersectsNode(n)) continue;
      if (n === clip.startContainer) start = clip.startOffset;
      if (n === clip.endContainer) end = clip.endOffset;
      if (end <= start) continue;
    }
    pieces.push({ node: n, start, end, from: text.length });
    text += n.data.slice(start, end);
  }
  return { text, pieces };
}

function rangeFor(pieces: Piece[], from: number, to: number): Range | null {
  const locate = (pos: number, isEnd: boolean) => {
    for (const p of pieces) {
      const len = p.end - p.start;
      if (isEnd ? pos <= p.from + len : pos < p.from + len) return { node: p.node, offset: p.start + (pos - p.from) };
    }
    return null;
  };
  const a = locate(from, false);
  const b = locate(to, true);
  if (!a || !b) return null;
  const r = document.createRange();
  try {
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
  } catch {
    return null;
  }
  return r;
}

function sentencesOf(el: Element, clip?: Range): Sentence[] {
  const { text, pieces } = textMap(el, clip);
  const out: Sentence[] = [];
  for (const s of splitSentences(text)) {
    const spoken = cleanForSpeech(s.text);
    if (!/[\p{L}\p{N}]/u.test(spoken)) continue;
    out.push({ text: spoken, range: rangeFor(pieces, s.start, s.end) });
  }
  return out;
}

/** Speakable elements inside `roots`, in document order, without nested duplicates. */
export function speakableIn(roots: Element[]): Element[] {
  const all = [...new Set(roots.flatMap((r) => [...(r.matches('[data-speak]') ? [r] : []), ...r.querySelectorAll('[data-speak]')]))];
  return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
}

export function sentencesFromElements(elements: Element[]): Sentence[] {
  return elements.flatMap((el) => sentencesOf(el));
}

/** Sentences of the speakable text inside a selection (code and UI chrome are left out). */
export function sentencesFromSelection(range: Range, scope: Element): Sentence[] {
  const els = speakableIn([scope]).filter((el) => range.intersectsNode(el));
  return els.flatMap((el) => sentencesOf(el, range));
}

/** The whole lesson, in reading order: intro, objectives, sections, takeaways. */
export function lessonParts(root: ParentNode = document): Element[] {
  return [...root.querySelectorAll('[data-listen-part]')];
}
