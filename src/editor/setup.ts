import { EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  keymap,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  placeholder,
} from "@codemirror/view";
import { history, historyKeymap, defaultKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { GFM } from "@lezer/markdown";
import { livePreview } from "./livepreview";
import { markdownInputRules } from "./inputrules";
import { linkClick } from "./links";
import { selectionToolbar } from "./selection-toolbar";

/* The editor's own look. Everything references the CSS variables defined in
   styles.css, so flipping Paper <-> Night needs no editor reconfiguration. */
const slateTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--text)",
    backgroundColor: "transparent",
    fontFamily: "var(--font-body)",
    fontSize: "var(--font-size)",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-body)",
    lineHeight: "var(--line-height)",
    overflowY: "auto",
    overflowX: "hidden",
  },
  ".cm-content": {
    maxWidth: "var(--measure)",
    margin: "0 auto",
    padding: "8vh 32px 40vh", /* generous breathing room top + bottom */
    caretColor: "var(--accent)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--accent)",
    borderLeftWidth: "2px",
  },
  // !important so our warm selection beats CodeMirror's high-specificity, light-mode default
  // (otherwise Night mode shows a blinding lavender selection).
  "& .cm-selectionBackground": { background: "var(--selection) !important" },
  "&.cm-focused .cm-selectionBackground": { background: "var(--selection) !important" },
  "& .cm-content ::selection": { background: "var(--selection)" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  ".cm-placeholder": { color: "var(--muted)", fontStyle: "italic" },

  /* ---- Markdown live-preview styling ---- */
  ".cm-md-marker": { color: "var(--muted)" },
  ".cm-md-h1": { fontSize: "1.7em", fontWeight: "700", lineHeight: "1.25" },
  ".cm-md-h2": { fontSize: "1.4em", fontWeight: "700", lineHeight: "1.3" },
  ".cm-md-h3": { fontSize: "1.2em", fontWeight: "650" },
  ".cm-md-h4": { fontSize: "1.05em", fontWeight: "650" },
  ".cm-md-h5, .cm-md-h6": { fontSize: "1em", fontWeight: "650", color: "var(--text-soft)" },
  ".cm-md-strong": { fontWeight: "700" },
  ".cm-md-em": { fontStyle: "italic" },
  ".cm-md-strike": { textDecoration: "line-through", color: "var(--text-soft)" },
  ".cm-md-link": { color: "var(--accent)", textDecoration: "underline", textUnderlineOffset: "2px" },
  ".cm-md-inline-code": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    background: "var(--code-bg)",
    padding: "0.1em 0.35em",
    borderRadius: "5px",
  },
  ".cm-md-code-line": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.9em",
    background: "var(--code-bg)",
  },
  ".cm-md-code-first": { borderRadius: "8px 8px 0 0", paddingTop: "0.3em" },
  ".cm-md-code-last": { borderRadius: "0 0 8px 8px", paddingBottom: "0.3em" },
  ".cm-md-quote": {
    borderLeft: "3px solid var(--accent-soft)",
    paddingLeft: "1em",
    color: "var(--text-soft)",
    fontStyle: "italic",
  },
  ".cm-md-bullet": { color: "var(--accent)" },
  ".cm-md-hr-line": {
    borderBottom: "1px solid var(--rule)",
    display: "block",
  },
  ".cm-md-task": {
    width: "15px",
    height: "15px",
    margin: "0 0.4em 0 0",
    verticalAlign: "-2px",
    accentColor: "var(--accent)",
    cursor: "pointer",
  },
});

export interface EditorOptions {
  doc: string;
  parent: HTMLElement;
  onChange: (doc: string) => void;
  onSelection?: () => void;
  appKeymap: Extension;
}

export function createEditor(opts: EditorOptions): EditorView {
  const extensions: Extension[] = [
    opts.appKeymap, // app shortcuts first so they win
    history(),
    drawSelection(),
    dropCursor(),
    EditorView.lineWrapping,
    EditorState.allowMultipleSelections.of(true),
    highlightActiveLine(),
    placeholder("Start writing…  (⌘K for commands)"),
    markdown({ base: markdownLanguage, extensions: [GFM] }),
    livePreview,
    linkClick,
    selectionToolbar,
    markdownInputRules(),
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
    slateTheme,
    EditorView.updateListener.of((u) => {
      if (u.docChanged) opts.onChange(u.state.doc.toString());
      if (u.selectionSet && opts.onSelection) opts.onSelection();
    }),
  ];

  return new EditorView({
    state: EditorState.create({ doc: opts.doc, extensions }),
    parent: opts.parent,
  });
}
