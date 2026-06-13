import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/* ----------------------------------------------------------------------------
   Formatting commands — the single source of truth for "make this bold", etc.
   Used by the keyboard shortcuts, the native menu, the ⌘K palette, and the
   selection toolbar. Each operates on the raw Markdown text (no hidden state).
   ---------------------------------------------------------------------------- */

/** Wrap/unwrap each selection with `left`/`right` markers (bold, italic, code…). */
function toggleWrap(view: EditorView, left: string, right = left) {
  view.dispatch(
    view.state.changeByRange((range) => {
      const doc = view.state.doc;
      const { from, to } = range;
      const before = doc.sliceString(Math.max(0, from - left.length), from);
      const after = doc.sliceString(to, Math.min(doc.length, to + right.length));

      // Markers sit just outside the selection → unwrap them.
      if (before === left && after === right) {
        return {
          changes: [
            { from: from - left.length, to: from },
            { from: to, to: to + right.length },
          ],
          range: EditorSelection.range(from - left.length, to - left.length),
        };
      }

      const inner = doc.sliceString(from, to);
      // Markers are inside the selection → unwrap them.
      if (
        inner.length >= left.length + right.length &&
        inner.startsWith(left) &&
        inner.endsWith(right)
      ) {
        return {
          changes: { from, to, insert: inner.slice(left.length, inner.length - right.length) },
          range: EditorSelection.range(from, to - left.length - right.length),
        };
      }

      // Otherwise wrap. With no selection, drop the caret between the markers.
      return {
        changes: { from, to, insert: left + inner + right },
        range:
          from === to
            ? EditorSelection.cursor(from + left.length)
            : EditorSelection.range(from + left.length, to + left.length),
      };
    }),
  );
  view.focus();
}

function insertLink(view: EditorView) {
  view.dispatch(
    view.state.changeByRange((range) => {
      const inner = view.state.sliceDoc(range.from, range.to);
      const insert = `[${inner}]()`;
      // Caret lands between the parens, ready for the URL.
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.cursor(range.from + inner.length + 3),
      };
    }),
  );
  view.focus();
}

/** Set every selected line to heading `level` (0 = strip heading). Toggles off if already there. */
function setHeading(view: EditorView, level: number) {
  const { state } = view;
  const range = state.selection.main;
  const first = state.doc.lineAt(range.from).number;
  const last = state.doc.lineAt(range.to).number;
  const changes = [];
  for (let n = first; n <= last; n++) {
    const line = state.doc.line(n);
    const m = /^(#{1,6})\s+/.exec(line.text);
    const current = m ? m[1].length : 0;
    const oldLen = m ? m[0].length : 0;
    const prefix = level === 0 || current === level ? "" : "#".repeat(level) + " ";
    changes.push({ from: line.from, to: line.from + oldLen, insert: prefix });
  }
  view.dispatch({ changes, userEvent: "format.heading" });
  view.focus();
}

const BLOCK = {
  quote: { prefix: () => "> " },
  bullet: { prefix: () => "- " },
  task: { prefix: () => "- [ ] " },
  ordered: { prefix: (i: number) => `${i}. ` },
};
const ANY_BLOCK_PREFIX = /^([-*+]\s\[[ xX]\]\s|[-*+]\s|\d+[.)]\s|>\s)/;

/** Toggle a block style across the selected lines (converts between kinds, strips if all on). */
function toggleBlock(view: EditorView, kind: keyof typeof BLOCK) {
  const { state } = view;
  const range = state.selection.main;
  const first = state.doc.lineAt(range.from).number;
  const last = state.doc.lineAt(range.to).number;

  const wanted =
    kind === "quote"
      ? /^>\s/
      : kind === "task"
        ? /^[-*+]\s\[[ xX]\]\s/
        : kind === "ordered"
          ? /^\d+[.)]\s/
          : /^[-*+]\s(?!\[[ xX]\]\s)/;

  let allOn = true;
  for (let n = first; n <= last; n++) {
    const body = state.doc.line(n).text.replace(/^\s*/, "");
    if (body === "") continue;
    if (!wanted.test(body)) {
      allOn = false;
      break;
    }
  }

  const changes = [];
  let i = 1;
  for (let n = first; n <= last; n++) {
    const line = state.doc.line(n);
    const indent = /^\s*/.exec(line.text)![0].length;
    const body = line.text.slice(indent);
    if (body === "" && !allOn) continue;
    const existing = ANY_BLOCK_PREFIX.exec(body);
    const exLen = existing ? existing[0].length : 0;
    const at = line.from + indent;
    changes.push({ from: at, to: at + exLen, insert: allOn ? "" : BLOCK[kind].prefix(i++) });
  }
  view.dispatch({ changes, userEvent: "format.block" });
  view.focus();
}

/** The command registry: every formatting action, keyed by id (shared with the native menu). */
export const format = {
  bold: (v: EditorView) => toggleWrap(v, "**"),
  italic: (v: EditorView) => toggleWrap(v, "*"),
  code: (v: EditorView) => toggleWrap(v, "`"),
  strike: (v: EditorView) => toggleWrap(v, "~~"),
  link: (v: EditorView) => insertLink(v),
  h1: (v: EditorView) => setHeading(v, 1),
  h2: (v: EditorView) => setHeading(v, 2),
  h3: (v: EditorView) => setHeading(v, 3),
  paragraph: (v: EditorView) => setHeading(v, 0),
  bullet: (v: EditorView) => toggleBlock(v, "bullet"),
  ordered: (v: EditorView) => toggleBlock(v, "ordered"),
  task: (v: EditorView) => toggleBlock(v, "task"),
  quote: (v: EditorView) => toggleBlock(v, "quote"),
};

export type FormatId = keyof typeof format;
