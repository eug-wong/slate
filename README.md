<p align="center">
  <img src="assets/icon.png" width="104" alt="Slate icon" />
</p>

<h1 align="center">Slate</h1>

<p align="center">A lightweight, elegant Markdown editor that just opens a <code>.md</code> file and lets you write.</p>

<p align="center">
  <img src="assets/screenshot-night.png" width="720" alt="Slate editing a Markdown document" />
</p>

No vault. No sign-in. No 150 MB Electron bundle. Slate opens a single Markdown file —
including straight from Finder's **Open With** — renders it inline as you type, and gets out
of your way. It's built to feel like writing on warm paper: snappy, calm, and quiet.

## Why

Every Markdown editor asks for something. Obsidian wants a vault. VS Code wants you to think
like a programmer. Notion wants your file on its servers. Slate just wants to open your file.

## Features

- **Hybrid live preview** — your text renders inline (headings, bold, links, lists, quotes,
  code, task checkboxes), but the line under your cursor reveals its raw Markdown. One surface,
  no modes, no split panes.
- **Never mangles your file** — the document in memory is always the literal Markdown you typed.
  Decorations only change how it looks, never the bytes on disk.
- **Warm & literary design** — a paper-toned palette (light *Paper* / warm dark *Night*),
  a refined reading measure, and motion that stays out of the way.
- **Command palette (⌘K)** — everything without a single visible toolbar.
- **Never lose work** — autosave for named files, plus a crash snapshot that restores unsaved
  drafts on relaunch.
- **Tiny & instant** — built on Tauri (system WebView + Rust), not Electron.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| ⌘K | Command palette |
| ⌘N / ⌘O / ⌘S / ⇧⌘S | New / Open / Save / Save As |
| ⇧⌘L | Toggle Paper / Night |
| ⇧⌘F | Focus mode (dim all but the current line) |
| ⇧⌘T | Typewriter scrolling |

## Install

Grab the `.dmg` from [Releases](../../releases), drag Slate to Applications, and open it.

> Slate isn't notarized with an Apple Developer ID yet, so on first launch macOS Gatekeeper
> will warn you. **Right-click the app → Open**, then confirm — you only need to do this once.

## Develop

Requires [Node](https://nodejs.org) + [pnpm](https://pnpm.io) and the
[Rust toolchain](https://rustup.rs).

```bash
pnpm install
pnpm tauri dev     # run in development
pnpm tauri build   # produce a .app / .dmg
```

## Architecture

- **Frontend:** Vite + vanilla TypeScript + [CodeMirror 6](https://codemirror.net). The live
  preview is a CodeMirror `ViewPlugin` that walks the Lezer Markdown tree and applies
  decorations (`src/editor/livepreview.ts`).
- **Backend:** Rust ([Tauri 2](https://tauri.app)) for file I/O, crash snapshots, and Finder
  file-association routing (`src-tauri/src/lib.rs`).

## Roadmap

- Inline image rendering and table editing in live preview (v0.2)
- Optional vendored [iA Writer fonts](https://github.com/iaolo/iA-Fonts) (SIL OFL)
- Windows & Linux builds

## License

[MIT](LICENSE) © Eugene Wong
