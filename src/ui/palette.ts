export interface PaletteCommand {
  title: string;
  hint?: string;
  run: () => void;
}

let openEl: HTMLElement | null = null;

/** Subsequence match — every query char appears in order. Returns false if no match. */
function matches(query: string, target: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  let i = 0;
  for (let j = 0; j < t.length && i < q.length; j++) {
    if (t[j] === q[i]) i++;
  }
  return i === q.length;
}

export function isPaletteOpen(): boolean {
  return openEl !== null;
}

export function openPalette(commands: PaletteCommand[], onClose?: () => void) {
  if (openEl) return;

  const backdrop = document.createElement("div");
  backdrop.className = "palette-backdrop";

  const panel = document.createElement("div");
  panel.className = "palette";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Type a command…";
  input.spellcheck = false;

  const list = document.createElement("ul");
  list.className = "palette-list";

  panel.append(input, list);
  backdrop.append(panel);
  document.body.append(backdrop);
  openEl = backdrop;

  let filtered: PaletteCommand[] = commands;
  let active = 0;

  const close = () => {
    backdrop.remove();
    openEl = null;
    onClose?.();
  };

  const render = () => {
    list.innerHTML = "";
    filtered.forEach((cmd, i) => {
      const li = document.createElement("li");
      li.className = "palette-item" + (i === active ? " active" : "");
      const title = document.createElement("span");
      title.textContent = cmd.title;
      li.append(title);
      if (cmd.hint) {
        const hint = document.createElement("span");
        hint.className = "hint";
        hint.textContent = cmd.hint;
        li.append(hint);
      }
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        close();
        cmd.run();
      });
      list.append(li);
    });
  };

  const refilter = () => {
    filtered = commands.filter((c) => matches(input.value.trim(), c.title));
    active = 0;
    render();
  };

  input.addEventListener("input", refilter);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      active = Math.min(active + 1, filtered.length - 1);
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      active = Math.max(active - 1, 0);
      render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = filtered[active];
      if (cmd) {
        close();
        cmd.run();
      }
    }
  });

  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) close();
  });

  render();
  input.focus();
}
