import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Extension } from "@codemirror/state";
import { type Command, EditorView, keymap } from "@codemirror/view";

/* Pressing Enter inside a list/quote continues it; on an empty item it exits. */
const continueList: Command = (view) => {
  const { state } = view;
  if (state.selection.ranges.length > 1) return false;
  const range = state.selection.main;
  if (!range.empty) return false;

  const line = state.doc.lineAt(range.head);
  const m = /^(\s*)(>|[-*+]|\d+[.)])(\s+)(\[[ xX]\]\s+)?/.exec(line.text);
  if (!m) return false;

  // Only continue when the caret is past the marker prefix.
  if (range.head < line.from + m[0].length) return false;

  const content = line.text.slice(m[0].length);
  if (content.trim() === "") {
    // Empty item → break out of the list.
    view.dispatch({
      changes: { from: line.from, to: line.to, insert: "" },
      selection: { anchor: line.from },
      userEvent: "delete.list",
    });
    return true;
  }

  const indent = m[1];
  const token = m[2];
  let next = indent;
  if (token === ">") next += "> ";
  else if (/^\d+[.)]$/.test(token)) next += parseInt(token, 10) + 1 + token.slice(-1) + " ";
  else next += token + " ";
  if (m[4]) next += "[ ] "; // continue a task list as an unchecked item

  const insert = "\n" + next;
  view.dispatch({
    changes: { from: range.head, insert },
    selection: { anchor: range.head + insert.length },
    userEvent: "input.list",
  });
  return true;
};

/* Tab / Shift-Tab nest and un-nest list items (and fall through to normal
   indentation when the line isn't a list item). */
const LIST_LINE = /^(\s*)([-*+]|\d+[.)])(\s)/;
const INDENT = "  ";

function selectedListLines(state: EditorState) {
  const out: { from: number; text: string }[] = [];
  const seen = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) {
      if (seen.has(n)) continue;
      seen.add(n);
      const line = state.doc.line(n);
      if (LIST_LINE.test(line.text)) out.push({ from: line.from, text: line.text });
    }
  }
  return out;
}

const indentList: Command = (view) => {
  const lines = selectedListLines(view.state);
  if (lines.length === 0) return false;
  view.dispatch({
    changes: lines.map((l) => ({ from: l.from, insert: INDENT })),
    userEvent: "input.indent",
  });
  return true;
};

const outdentList: Command = (view) => {
  const lines = selectedListLines(view.state);
  if (lines.length === 0) return false;
  const changes = [];
  for (const l of lines) {
    const m = /^( {1,2}|\t)/.exec(l.text);
    if (m) changes.push({ from: l.from, to: l.from + m[0].length });
  }
  if (changes.length === 0) return false;
  view.dispatch({ changes, userEvent: "delete.outdent" });
  return true;
};

/* Typing a wrapping character around a selection wraps it instead of replacing. */
const WRAP: Record<string, string> = {
  "*": "*",
  _: "_",
  "`": "`",
  "[": "]",
  "(": ")",
  '"': '"',
};

const wrapSelection = EditorView.inputHandler.of((view, from, to, text) => {
  if (from === to) return false;
  const close = WRAP[text];
  if (!close) return false;
  const inner = view.state.sliceDoc(from, to);
  view.dispatch({
    changes: { from, to, insert: text + inner + close },
    selection: { anchor: from + text.length, head: to + text.length },
    userEvent: "input.wrap",
  });
  return true;
});

/* Pasting a URL over a selection turns the selection into a Markdown link. */
const smartPaste = EditorView.domEventHandlers({
  paste(event, view) {
    const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
    const sel = view.state.selection.main;
    if (!sel.empty && /^(https?:\/\/|mailto:)\S+$/.test(text)) {
      const inner = view.state.sliceDoc(sel.from, sel.to);
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: `[${inner}](${text})` },
        selection: { anchor: sel.from + inner.length + 3 + text.length + 1 },
        userEvent: "input.paste",
      });
      event.preventDefault();
      return true;
    }
    return false;
  },
});

/* Smart typography — opt-in, default off. Transforms only as you type, so it
   never rewrites bytes when a file is opened. Skipped inside code. */
let smartOn = localStorage.getItem("slate.smartType") === "1";
export function setSmartTypography(on: boolean) {
  smartOn = on;
  localStorage.setItem("slate.smartType", on ? "1" : "0");
}
export function smartTypographyEnabled(): boolean {
  return smartOn;
}

const smartTypography = EditorView.inputHandler.of((view, from, to, text) => {
  if (!smartOn || from !== to || text.length !== 1) return false;

  for (let n = syntaxTree(view.state).resolveInner(from, -1); n; n = n.parent!) {
    if (n.name === "InlineCode" || n.name === "FencedCode" || n.name === "CodeText") return false;
    if (!n.parent) break;
  }

  const before = from > 0 ? view.state.sliceDoc(from - 1, from) : "";
  const before2 = from > 1 ? view.state.sliceDoc(from - 2, from) : "";
  const opensQuote = before === "" || /[\s([{]/.test(before);

  let replaceFrom = from;
  let insert: string;
  if (text === '"') insert = opensQuote ? "“" : "”";
  else if (text === "'") insert = opensQuote ? "‘" : "’";
  else if (text === "-" && before === "–") (replaceFrom = from - 1), (insert = "—");
  else if (text === "-" && before === "-") (replaceFrom = from - 1), (insert = "–");
  else if (text === "." && before2 === "..") (replaceFrom = from - 2), (insert = "…");
  else return false;

  view.dispatch({
    changes: { from: replaceFrom, to, insert },
    selection: { anchor: replaceFrom + insert.length },
    userEvent: "input.smarttype",
  });
  return true;
});

export function markdownInputRules(): Extension {
  return [
    keymap.of([
      { key: "Enter", run: continueList },
      { key: "Tab", run: indentList },
      { key: "Shift-Tab", run: outdentList },
    ]),
    wrapSelection,
    smartTypography,
    smartPaste,
  ];
}
