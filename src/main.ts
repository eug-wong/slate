import { undo, redo, selectAll } from "@codemirror/commands";
import { EditorView, keymap } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createEditor } from "./editor/setup";
import { format } from "./editor/format";
import { setSmartTypography, smartTypographyEnabled } from "./editor/inputrules";
import { Files } from "./files";
import { initTheme, toggleTheme } from "./ui/theme";
import { isCheatsheetOpen, toggleCheatsheet } from "./ui/cheatsheet";
import { isPaletteOpen, openPalette, type PaletteCommand } from "./ui/palette";

initTheme();

// Make the top strip drag the window. data-tauri-drag-region stops working once
// the webview is focused on macOS, so call startDragging() explicitly.
const titlebar = document.getElementById("titlebar");
titlebar?.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  const win = getCurrentWindow();
  if (e.detail === 2) void win.toggleMaximize();
  else void win.startDragging();
});

const parent = document.getElementById("editor")!;
const statusFile = document.getElementById("status-file")!;
const statusSaved = document.getElementById("status-saved")!;
const statusCount = document.getElementById("status-count")!;

let view: EditorView;
let typewriter = false;
let focusMode = false;

/* ---- status bar ---- */
let statusHideTimer = 0;
function revealStatus() {
  document.body.classList.add("show-status");
  clearTimeout(statusHideTimer);
  statusHideTimer = window.setTimeout(() => document.body.classList.remove("show-status"), 1600);
}
function showStatus(text: string) {
  statusSaved.textContent = text;
  revealStatus();
}
function updateFileStatus(name: string | null, dirty: boolean) {
  statusFile.textContent = (name ?? "Untitled") + (dirty ? " •" : "");
}
function updateCount() {
  const words = (view.state.doc.toString().match(/\S+/g) || []).length;
  statusCount.textContent = `${words} word${words === 1 ? "" : "s"}`;
}

const files = new Files(
  {
    getText: () => view.state.doc.toString(),
    setText: (t) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: t } }),
  },
  showStatus,
  updateFileStatus,
);

function focusEditor() {
  view.focus();
}
function centerCaret() {
  requestAnimationFrame(() => {
    view.dispatch({
      effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: "center" }),
    });
  });
}
function toggleFocus() {
  focusMode = !focusMode;
  parent.classList.toggle("focus-mode", focusMode);
  showStatus(focusMode ? "Focus mode on" : "Focus mode off");
  focusEditor();
}
function toggleTypewriter() {
  typewriter = !typewriter;
  if (typewriter) centerCaret();
  showStatus(typewriter ? "Typewriter on" : "Typewriter off");
  focusEditor();
}

function commandPalette() {
  if (isPaletteOpen()) return;
  const cmds: PaletteCommand[] = [
    { title: "New", hint: "⌘N", run: () => void files.newDoc().then(focusEditor) },
    { title: "Open…", hint: "⌘O", run: () => void files.openDialogFlow().then(focusEditor) },
    { title: "Save", hint: "⌘S", run: () => void files.save().then(focusEditor) },
    { title: "Save As…", hint: "⇧⌘S", run: () => void files.saveAs().then(focusEditor) },
    { title: "Bold", hint: "⌘B", run: () => format.bold(view) },
    { title: "Italic", hint: "⌘I", run: () => format.italic(view) },
    { title: "Inline code", hint: "⌘E", run: () => format.code(view) },
    { title: "Link", hint: "⇧⌘K", run: () => format.link(view) },
    { title: "Heading 1", hint: "⌘1", run: () => format.h1(view) },
    { title: "Heading 2", hint: "⌘2", run: () => format.h2(view) },
    { title: "Bullet list", hint: "⇧⌘8", run: () => format.bullet(view) },
    { title: "Quote", hint: "⇧⌘9", run: () => format.quote(view) },
    { title: "Toggle Theme", hint: "⇧⌘L", run: () => (toggleTheme(), focusEditor()) },
    {
      title: focusMode ? "Disable Focus Mode" : "Focus Mode",
      hint: "⇧⌘F",
      run: toggleFocus,
    },
    {
      title: typewriter ? "Disable Typewriter" : "Typewriter Scrolling",
      hint: "⇧⌘T",
      run: toggleTypewriter,
    },
    {
      title: smartTypographyEnabled() ? "Smart Typography: On → Off" : "Smart Typography: Off → On",
      run: () => {
        setSmartTypography(!smartTypographyEnabled());
        showStatus(smartTypographyEnabled() ? "Smart typography on" : "Smart typography off");
        focusEditor();
      },
    },
    { title: "Keyboard Shortcuts", hint: "⌘/", run: () => toggleCheatsheet(focusEditor) },
  ];
  openPalette(cmds, focusEditor);
}

/* Command registry — shared by the keymap, the native menu, and the palette. */
const commands: Record<string, () => void> = {
  "file.new": () => void files.newDoc().then(focusEditor),
  "file.open": () => void files.openDialogFlow().then(focusEditor),
  "file.save": () => void files.save().then(focusEditor),
  "file.saveAs": () => void files.saveAs().then(focusEditor),
  "edit.undo": () => (undo(view), focusEditor()),
  "edit.redo": () => (redo(view), focusEditor()),
  "edit.selectAll": () => (selectAll(view), focusEditor()),
  "format.bold": () => format.bold(view),
  "format.italic": () => format.italic(view),
  "format.code": () => format.code(view),
  "format.link": () => format.link(view),
  "format.h1": () => format.h1(view),
  "format.h2": () => format.h2(view),
  "format.h3": () => format.h3(view),
  "format.paragraph": () => format.paragraph(view),
  "format.bullet": () => format.bullet(view),
  "format.ordered": () => format.ordered(view),
  "format.quote": () => format.quote(view),
  "view.palette": () => commandPalette(),
  "view.theme": () => (toggleTheme(), focusEditor()),
  "view.focus": () => toggleFocus(),
  "view.typewriter": () => toggleTypewriter(),
  "help.shortcuts": () => {
    if (!isCheatsheetOpen()) toggleCheatsheet(focusEditor);
  },
};

// Keyboard shortcuts → the same registry. (Undo/redo/select-all use CodeMirror's own keymap.)
const SHORTCUTS: [string, string][] = [
  ["Mod-b", "format.bold"],
  ["Mod-i", "format.italic"],
  ["Mod-e", "format.code"],
  ["Mod-Shift-k", "format.link"],
  ["Mod-1", "format.h1"],
  ["Mod-2", "format.h2"],
  ["Mod-3", "format.h3"],
  ["Mod-0", "format.paragraph"],
  ["Mod-Shift-8", "format.bullet"],
  ["Mod-Shift-7", "format.ordered"],
  ["Mod-Shift-9", "format.quote"],
  ["Mod-n", "file.new"],
  ["Mod-o", "file.open"],
  ["Mod-s", "file.save"],
  ["Mod-Shift-s", "file.saveAs"],
  ["Mod-k", "view.palette"],
  ["Mod-Shift-l", "view.theme"],
  ["Mod-Shift-f", "view.focus"],
  ["Mod-Shift-t", "view.typewriter"],
  ["Mod-/", "help.shortcuts"],
];
const appKeymap = keymap.of(
  SHORTCUTS.map(([key, id]) => ({
    key,
    preventDefault: true,
    run: () => {
      commands[id]();
      return true;
    },
  })),
);

async function boot() {
  view = createEditor({
    doc: "",
    parent,
    appKeymap,
    onChange: () => {
      files.onChange();
      updateCount();
      revealStatus();
      if (typewriter) centerCaret();
    },
    onSelection: () => {
      if (typewriter) centerCaret();
    },
  });

  const pending = await invoke<string | null>("take_pending_file").catch(() => null);
  if (pending) await files.openPath(pending);
  else await files.tryRecoverSnapshot();

  updateFileStatus(files.path, files.dirty);
  updateCount();

  // Files opened while running, and native menu clicks, arrive as events.
  await listen<string>("open-file", (e) => void files.openPath(e.payload));
  await listen<string>("menu", (e) => commands[e.payload]?.());

  window.addEventListener("blur", () => files.flushOnBlur());
  view.focus();

  await getCurrentWindow().show();
}

void boot();
