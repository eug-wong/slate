import { EditorView, keymap } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createEditor } from "./editor/setup";
import { setSmartTypography, smartTypographyEnabled } from "./editor/inputrules";
import { Files } from "./files";
import { initTheme, toggleTheme } from "./ui/theme";
import { isPaletteOpen, openPalette, type PaletteCommand } from "./ui/palette";

initTheme();

const parent = document.getElementById("editor")!;
const statusSaved = document.getElementById("status-saved")!;
const statusCount = document.getElementById("status-count")!;

let view: EditorView;
let typewriter = false;
let focusMode = false;

/* ---- status bar: reveal on activity, fade when idle ---- */
let statusHideTimer = 0;
function revealStatus() {
  document.body.classList.add("show-status");
  clearTimeout(statusHideTimer);
  statusHideTimer = window.setTimeout(
    () => document.body.classList.remove("show-status"),
    1600,
  );
}
function showStatus(text: string) {
  statusSaved.textContent = text;
  revealStatus();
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
}

function toggleTypewriter() {
  typewriter = !typewriter;
  if (typewriter) centerCaret();
  showStatus(typewriter ? "Typewriter on" : "Typewriter off");
}

function commandPalette() {
  if (isPaletteOpen()) return;
  const cmds: PaletteCommand[] = [
    { title: "New", hint: "⌘N", run: () => void files.newDoc().then(focusEditor) },
    { title: "Open…", hint: "⌘O", run: () => void files.openDialogFlow().then(focusEditor) },
    { title: "Save", hint: "⌘S", run: () => void files.save().then(focusEditor) },
    { title: "Save As…", hint: "⇧⌘S", run: () => void files.saveAs().then(focusEditor) },
    { title: "Toggle Theme", hint: "⇧⌘L", run: () => (toggleTheme(), focusEditor()) },
    {
      title: focusMode ? "Disable Focus Mode" : "Focus Mode",
      hint: "⇧⌘F",
      run: () => (toggleFocus(), focusEditor()),
    },
    {
      title: typewriter ? "Disable Typewriter" : "Typewriter Scrolling",
      hint: "⇧⌘T",
      run: () => (toggleTypewriter(), focusEditor()),
    },
    {
      title: smartTypographyEnabled() ? "Smart Typography: On → Off" : "Smart Typography: Off → On",
      run: () => {
        setSmartTypography(!smartTypographyEnabled());
        showStatus(smartTypographyEnabled() ? "Smart typography on" : "Smart typography off");
        focusEditor();
      },
    },
    { title: "Word Count", run: () => (revealStatus(), focusEditor()) },
  ];
  openPalette(cmds, focusEditor);
}

const appKeymap = keymap.of([
  { key: "Mod-s", preventDefault: true, run: () => (void files.save(), true) },
  { key: "Mod-Shift-s", preventDefault: true, run: () => (void files.saveAs(), true) },
  { key: "Mod-o", preventDefault: true, run: () => (void files.openDialogFlow(), true) },
  { key: "Mod-n", preventDefault: true, run: () => (void files.newDoc(), true) },
  { key: "Mod-k", preventDefault: true, run: () => (commandPalette(), true) },
  { key: "Mod-Shift-l", preventDefault: true, run: () => (toggleTheme(), true) },
  { key: "Mod-Shift-f", preventDefault: true, run: () => (toggleFocus(), true) },
  { key: "Mod-Shift-t", preventDefault: true, run: () => (toggleTypewriter(), true) },
]);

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

  // A file passed at launch (Finder "Open With" / CLI arg) takes priority;
  // otherwise recover an unsaved draft if we crashed last time.
  const pending = await invoke<string | null>("take_pending_file").catch(() => null);
  if (pending) await files.openPath(pending);
  else await files.tryRecoverSnapshot();

  updateCount();

  // Files opened while already running arrive as events.
  await listen<string>("open-file", (e) => void files.openPath(e.payload));

  // Persist named/dirty buffers when the window loses focus.
  window.addEventListener("blur", () => files.flushOnBlur());

  view.focus();

  // Reveal the window only now — after first paint, fonts, and any file load —
  // so the user never sees a blank/loading frame.
  await getCurrentWindow().show();
}

void boot();
