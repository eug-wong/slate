import { syntaxTree } from "@codemirror/language";
import { type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";

/* ----------------------------------------------------------------------------
   Live preview: walk the Lezer Markdown tree and decorate the *raw* document so
   it reads like rendered output, while the line under the caret reveals its
   real Markdown source. The document text itself is never altered — decorations
   only change painting — so the file on disk is always exactly what you typed.
   ---------------------------------------------------------------------------- */

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-md-bullet";
    s.textContent = "•";
    return s;
  }
}

class HrWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-md-hr-line";
    return s;
  }
}

class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly from: number,
    readonly to: number,
    readonly view: EditorView,
  ) {
    super();
  }
  eq(o: CheckboxWidget) {
    return o.checked === this.checked && o.from === this.from;
  }
  toDOM() {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "cm-md-task";
    box.checked = this.checked;
    box.addEventListener("mousedown", (e) => {
      e.preventDefault();
      this.view.dispatch({
        changes: { from: this.from, to: this.to, insert: this.checked ? "[ ]" : "[x]" },
      });
    });
    return box;
  }
  ignoreEvent() {
    return false;
  }
}

const markerMark = Decoration.mark({ class: "cm-md-marker" });

/** Full-line span(s) currently touched by a selection — used for active-line reveal. */
function activeRanges(view: EditorView): { from: number; to: number }[] {
  const doc = view.state.doc;
  return view.state.selection.ranges.map((r) => ({
    from: doc.lineAt(r.from).from,
    to: doc.lineAt(r.to).to,
  }));
}

function buildDecorations(view: EditorView): { deco: DecorationSet; atomic: DecorationSet } {
  const all: Range<Decoration>[] = [];
  const atom: Range<Decoration>[] = [];
  const doc = view.state.doc;
  const active = activeRanges(view);
  // Block reveal: caret is on the construct's logical line (headings, quotes, list marks).
  const isActive = (from: number, to: number) =>
    active.some((a) => from <= a.to && to >= a.from);
  // Inline reveal: caret is *within or touching* this specific construct, so a long
  // paragraph only un-hides the markup you're actually editing — not the whole line.
  const caretTouches = (from: number, to: number) =>
    view.state.selection.ranges.some((r) => r.from <= to && r.to >= from);

  const hide = (from: number, to: number) => {
    if (from >= to) return;
    all.push(Decoration.replace({}).range(from, to));
    atom.push(Decoration.replace({}).range(from, to));
  };
  const hideWidget = (from: number, to: number, widget: WidgetType) => {
    all.push(Decoration.replace({ widget }).range(from, to));
    atom.push(Decoration.replace({ widget }).range(from, to));
  };
  const lineClass = (pos: number, cls: string) =>
    all.push(Decoration.line({ class: cls }).range(doc.lineAt(pos).from));

  /** A syntax marker: faint when revealed (being edited), hidden otherwise. */
  const showOrHide = (from: number, to: number, reveal: boolean, eatSpace = false) => {
    if (reveal) {
      all.push(markerMark.range(from, to));
    } else {
      let end = to;
      if (eatSpace) while (end < doc.length && doc.sliceString(end, end + 1) === " ") end++;
      hide(from, end);
    }
  };

  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from: vFrom,
      to: vTo,
      enter: (node) => {
        const name = node.name;
        const nf = node.from;
        const nt = node.to;

        // Headings — keep the size even while editing; only the ### marks toggle.
        const heading = /^ATXHeading(\d)$/.exec(name);
        if (heading) {
          lineClass(nf, `cm-md-h${heading[1]}`);
          return;
        }

        switch (name) {
          case "HeaderMark":
            showOrHide(nf, nt, isActive(nf, nt), true);
            break;
          case "EmphasisMark":
          case "CodeMark":
          case "StrikethroughMark":
          case "LinkMark":
          case "URL": {
            // Reveal only when the caret is inside the enclosing inline construct.
            const p = node.node.parent;
            showOrHide(nf, nt, caretTouches(p ? p.from : nf, p ? p.to : nt));
            break;
          }
          case "QuoteMark":
            showOrHide(nf, nt, isActive(nf, nt), true);
            break;

          case "StrongEmphasis":
            all.push(Decoration.mark({ class: "cm-md-strong" }).range(nf, nt));
            break;
          case "Emphasis":
            all.push(Decoration.mark({ class: "cm-md-em" }).range(nf, nt));
            break;
          case "Strikethrough":
            all.push(Decoration.mark({ class: "cm-md-strike" }).range(nf, nt));
            break;
          case "InlineCode":
            all.push(Decoration.mark({ class: "cm-md-inline-code" }).range(nf, nt));
            break;
          case "Link":
            all.push(Decoration.mark({ class: "cm-md-link" }).range(nf, nt));
            break;

          case "Blockquote": {
            const s = doc.lineAt(nf).number;
            const e = doc.lineAt(nt).number;
            for (let l = s; l <= e; l++) lineClass(doc.line(l).from, "cm-md-quote");
            break;
          }
          case "FencedCode": {
            const s = doc.lineAt(nf).number;
            const e = doc.lineAt(nt).number;
            for (let l = s; l <= e; l++) {
              let cls = "cm-md-code-line";
              if (l === s) cls += " cm-md-code-first";
              if (l === e) cls += " cm-md-code-last";
              lineClass(doc.line(l).from, cls);
            }
            break;
          }
          case "HorizontalRule":
            if (isActive(nf, nt)) all.push(markerMark.range(nf, nt));
            else hideWidget(nf, nt, new HrWidget());
            break;

          case "ListMark": {
            const marker_ = doc.sliceString(nf, nt);
            const isBullet = marker_ === "-" || marker_ === "*" || marker_ === "+";
            const after = doc.sliceString(nt, Math.min(doc.length, nt + 6));
            const task = /^(\s*)\[[ xX]\]/.exec(after);
            if (isActive(nf, nt)) {
              all.push(markerMark.range(nf, nt));
            } else if (task) {
              hide(nf, nt + task[1].length); // collapse dash + spaces; checkbox stands in
            } else if (isBullet) {
              hideWidget(nf, nt, new BulletWidget());
            } else {
              all.push(markerMark.range(nf, nt)); // ordered "1." — keep, faint
            }
            break;
          }
          case "TaskMarker": {
            const checked = /[xX]/.test(doc.sliceString(nf, nt));
            hideWidget(nf, nt, new CheckboxWidget(checked, nf, nt, view));
            break;
          }
        }
      },
    });
  }

  return { deco: Decoration.set(all, true), atomic: Decoration.set(atom, true) };
}

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    atomic: DecorationSet;
    constructor(view: EditorView) {
      const built = buildDecorations(view);
      this.decorations = built.deco;
      this.atomic = built.atomic;
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.viewportChanged) {
        const built = buildDecorations(u.view);
        this.decorations = built.deco;
        this.atomic = built.atomic;
      }
    }
  },
  {
    decorations: (v) => v.decorations,
    provide: (plugin) =>
      EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? Decoration.none),
  },
);
