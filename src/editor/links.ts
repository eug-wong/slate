import { syntaxTree } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";

/* Cmd/Ctrl-click a rendered link to open it in the default browser. */
export const linkClick = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (!(event.metaKey || event.ctrlKey)) return false;
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
    if (pos == null) return false;

    let url: string | null = null;
    for (let n = syntaxTree(view.state).resolveInner(pos, 1); n; n = n.parent!) {
      if (n.name === "URL") {
        url = view.state.sliceDoc(n.from, n.to);
        break;
      }
      if (n.name === "Link") {
        const urlNode = n.getChild("URL");
        if (urlNode) url = view.state.sliceDoc(urlNode.from, urlNode.to);
        break;
      }
      if (!n.parent) break;
    }

    if (url) {
      event.preventDefault();
      void invoke("open_url", { url });
      return true;
    }
    return false;
  },
});
