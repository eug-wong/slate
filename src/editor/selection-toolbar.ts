import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { format } from "./format";

/* A small contextual toolbar that floats above a non-empty selection — the
   discoverable way to bold/italicize without knowing the Markdown syntax. */

interface Btn {
  label: string;
  title: string;
  className?: string;
  run: (v: EditorView) => void;
}

const BUTTONS: Btn[] = [
  { label: "B", title: "Bold  ⌘B", className: "b", run: format.bold },
  { label: "I", title: "Italic  ⌘I", className: "i", run: format.italic },
  { label: "</>", title: "Code  ⌘E", className: "code", run: format.code },
  { label: "🔗", title: "Link  ⇧⌘K", run: format.link },
  { label: "H", title: "Heading  ⌘1", className: "h", run: format.h1 },
];

class SelectionToolbar {
  dom: HTMLElement;

  constructor(private view: EditorView) {
    this.dom = document.createElement("div");
    this.dom.className = "cm-sel-toolbar";
    for (const b of BUTTONS) {
      const el = document.createElement("button");
      el.textContent = b.label;
      el.title = b.title;
      if (b.className) el.className = b.className;
      el.addEventListener("mousedown", (e) => {
        e.preventDefault(); // keep the selection + editor focus
        b.run(this.view);
      });
      this.dom.appendChild(el);
    }
    document.body.appendChild(this.dom);
    this.hide();
  }

  update(u: ViewUpdate) {
    if (u.docChanged || u.selectionSet || u.focusChanged || u.geometryChanged) {
      // Defer: coordsAtPos needs the new layout, which isn't measured yet mid-update.
      this.view.requestMeasure({ read: () => this.reposition() });
    }
  }

  private reposition() {
    const sel = this.view.state.selection.main;
    if (sel.empty || !this.view.hasFocus) {
      this.hide();
      return;
    }
    const a = this.view.coordsAtPos(sel.from);
    const b = this.view.coordsAtPos(sel.to);
    if (!a || !b) {
      this.hide();
      return;
    }
    this.dom.classList.add("visible");
    const centerX = (a.left + b.left) / 2;
    const rect = this.dom.getBoundingClientRect();
    let top = Math.min(a.top, b.top) - rect.height - 8;
    if (top < 8) top = Math.max(a.bottom, b.bottom) + 8; // flip below if no room above
    this.dom.style.left = `${centerX}px`;
    this.dom.style.top = `${top}px`;
  }

  private hide() {
    this.dom.classList.remove("visible");
  }

  destroy() {
    this.dom.remove();
  }
}

export const selectionToolbar = ViewPlugin.fromClass(SelectionToolbar);
