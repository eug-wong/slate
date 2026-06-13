/* A ⌘/ overlay listing keyboard shortcuts, grouped. Reuses the palette modal look. */

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: "Format",
    items: [
      ["Bold", "⌘B"],
      ["Italic", "⌘I"],
      ["Inline code", "⌘E"],
      ["Link", "⇧⌘K"],
      ["Heading 1 / 2 / 3", "⌘1 ⌘2 ⌘3"],
      ["Plain paragraph", "⌘0"],
      ["Bullet / ordered list", "⇧⌘8 / ⇧⌘7"],
      ["Quote", "⇧⌘9"],
    ],
  },
  {
    title: "File",
    items: [
      ["New", "⌘N"],
      ["Open", "⌘O"],
      ["Save", "⌘S"],
      ["Save As", "⇧⌘S"],
    ],
  },
  {
    title: "View",
    items: [
      ["Command palette", "⌘K"],
      ["Toggle theme", "⇧⌘L"],
      ["Focus mode", "⇧⌘F"],
      ["Typewriter scrolling", "⇧⌘T"],
      ["This cheatsheet", "⌘/"],
    ],
  },
];

let open = false;

export function isCheatsheetOpen(): boolean {
  return open;
}

export function toggleCheatsheet(onClose?: () => void) {
  if (open) return;
  open = true;

  const backdrop = document.createElement("div");
  backdrop.className = "palette-backdrop";

  const panel = document.createElement("div");
  panel.className = "palette cheatsheet";

  const heading = document.createElement("div");
  heading.className = "cheatsheet-title";
  heading.textContent = "Keyboard shortcuts";
  panel.appendChild(heading);

  for (const group of GROUPS) {
    const g = document.createElement("div");
    g.className = "cheatsheet-group";
    const gt = document.createElement("div");
    gt.className = "cheatsheet-group-title";
    gt.textContent = group.title;
    g.appendChild(gt);
    for (const [name, keys] of group.items) {
      const row = document.createElement("div");
      row.className = "cheatsheet-row";
      const n = document.createElement("span");
      n.textContent = name;
      const k = document.createElement("span");
      k.className = "hint";
      k.textContent = keys;
      row.append(n, k);
      g.appendChild(row);
    }
    panel.appendChild(g);
  }

  backdrop.appendChild(panel);
  document.body.appendChild(backdrop);

  const close = () => {
    backdrop.remove();
    open = false;
    onClose?.();
  };
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) close();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      document.removeEventListener("keydown", onKey);
    }
  };
  document.addEventListener("keydown", onKey);
}
