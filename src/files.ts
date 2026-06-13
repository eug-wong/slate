import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog, save as saveDialog, ask } from "@tauri-apps/plugin-dialog";

export interface FileHost {
  getText(): string;
  setText(text: string): void;
}

const MD_FILTER = [{ name: "Markdown", extensions: ["md", "markdown", "mdown", "mkd", "txt"] }];

function basename(p: string): string {
  return p.split(/[\\/]/).pop() || p;
}

/**
 * Owns the document's relationship to disk: path, dirty tracking, autosave for
 * named files, a crash snapshot so unsaved work is never lost, and the window
 * title's dirty dot. The editor text itself lives in CodeMirror.
 */
export class Files {
  path: string | null = null;
  private lastSaved = "";
  private autosaveTimer: number | null = null;
  private snapshotTimer: number | null = null;

  constructor(
    private host: FileHost,
    private onStatus: (text: string) => void,
    private onFile: (name: string | null, dirty: boolean) => void = () => {},
  ) {}

  get dirty(): boolean {
    return this.host.getText() !== this.lastSaved;
  }

  /** Called on every edit. */
  onChange() {
    this.updateTitle();
    if (this.path) this.scheduleAutosave();
    this.scheduleSnapshot();
  }

  private updateTitle() {
    const name = this.path ? basename(this.path) : "Untitled";
    const dot = this.dirty ? "• " : "";
    void getCurrentWindow().setTitle(`${dot}${name} — Slate`);
    this.onFile(this.path ? basename(this.path) : null, this.dirty);
  }

  private scheduleAutosave() {
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = window.setTimeout(() => {
      if (this.path && this.dirty) void this.save(true);
    }, 800);
  }

  private scheduleSnapshot() {
    if (this.snapshotTimer) clearTimeout(this.snapshotTimer);
    this.snapshotTimer = window.setTimeout(() => {
      if (this.dirty) void invoke("write_snapshot", { contents: this.host.getText() });
    }, 1000);
  }

  private async guardUnsaved(): Promise<boolean> {
    if (!this.dirty) return true;
    return ask("You have unsaved changes. Discard them?", {
      title: "Slate",
      kind: "warning",
    });
  }

  async newDoc() {
    if (!(await this.guardUnsaved())) return;
    this.host.setText("");
    this.path = null;
    this.lastSaved = "";
    await invoke("clear_snapshot");
    this.updateTitle();
    this.onStatus("New");
  }

  async openDialogFlow() {
    if (!(await this.guardUnsaved())) return;
    const selected = await openDialog({ multiple: false, filters: MD_FILTER });
    if (typeof selected === "string") await this.openPath(selected);
  }

  async openPath(path: string) {
    try {
      const text = await invoke<string>("read_file", { path });
      this.host.setText(text);
      this.path = path;
      this.lastSaved = text;
      await invoke("clear_snapshot");
      this.updateTitle();
      this.onStatus("Opened");
    } catch (e) {
      this.onStatus(`Couldn't open: ${e}`);
    }
  }

  async save(silent = false) {
    if (!this.path) return this.saveAs();
    try {
      const text = this.host.getText();
      await invoke("write_file", { path: this.path, contents: text });
      this.lastSaved = text;
      await invoke("clear_snapshot");
      this.updateTitle();
      if (!silent) this.onStatus("Saved");
    } catch (e) {
      this.onStatus(`Couldn't save: ${e}`);
    }
  }

  async saveAs() {
    const path = await saveDialog({
      defaultPath: this.path ?? "Untitled.md",
      filters: MD_FILTER,
    });
    if (!path) return;
    this.path = path;
    await this.save();
  }

  /** On boot, recover an unsaved buffer if the app didn't exit cleanly. */
  async tryRecoverSnapshot(): Promise<boolean> {
    const snap = await invoke<string | null>("read_snapshot");
    if (snap && snap.length > 0) {
      this.host.setText(snap);
      this.lastSaved = ""; // recovered content is unsaved by definition
      this.updateTitle();
      this.onStatus("Recovered unsaved draft");
      return true;
    }
    return false;
  }

  /** Persist named, dirty buffers when the window loses focus. */
  flushOnBlur() {
    if (this.path && this.dirty) void this.save(true);
    else if (this.dirty) void invoke("write_snapshot", { contents: this.host.getText() });
  }
}
