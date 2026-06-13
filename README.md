<p align="center">
  <img src="assets/icon.png" width="104" alt="Slate icon" />
</p>

<h1 align="center">Slate</h1>

<p align="center">A lightweight, elegant Markdown editor that just opens a <code>.md</code> file and lets you write.</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-macOS%20·%20Apple%20Silicon-1c1b19?style=flat-square" alt="macOS" />
  <img src="https://img.shields.io/badge/built%20with-Tauri%202-24c8db?style=flat-square" alt="Tauri 2" />
  <img src="https://img.shields.io/github/v/tag/eug-wong/slate?style=flat-square&label=version&color=b3613a" alt="version" />
  <img src="https://img.shields.io/badge/license-MIT-b3613a?style=flat-square" alt="MIT" />
</p>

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
  no modes, no split panes — and the document in memory is always the literal Markdown you
  typed, so the bytes on disk are never mangled.
- **Formatting you can actually find** — real shortcuts (⌘B / ⌘I / ⌘E, ⌘1–3, …), a native
  **Format menu**, a ⌘K command palette, a **⌘/ cheatsheet**, and a contextual toolbar that
  floats up when you select text.

  <p align="center"><img src="assets/screenshot-toolbar.png" width="560" alt="Selection toolbar" /></p>

- **Warm & literary design** — a paper-toned palette (light *Paper* / warm dark *Night*),
  the [iA Writer](https://github.com/iaolo/iA-Fonts) typefaces, a comfortable reading measure,
  and motion that stays out of the way.
- **Never lose work** — autosave for named files plus a crash snapshot that restores unsaved
  drafts on relaunch.
- **Tiny & instant** — a ~3.4 MB installer and a ~9 MB app, built on Tauri (system WebView +
  Rust), not Electron.

## Keyboard shortcuts

| | |
| --- | --- |
| **Format** | ⌘B bold · ⌘I italic · ⌘E code · ⇧⌘K link · ⌘1–3 headings · ⌘0 paragraph · ⇧⌘8/7 lists · ⇧⌘9 quote · Tab / ⇧Tab nest |
| **File** | ⌘N new · ⌘O open · ⌘S save · ⇧⌘S save as |
| **View** | ⌘K command palette · ⇧⌘L theme · ⇧⌘F focus mode · ⇧⌘T typewriter · ⌘/ all shortcuts |

## Install

Grab the latest `.dmg` from [Releases](../../releases), drag Slate to Applications, and open it.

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

## How it works

- **Frontend:** Vite + vanilla TypeScript + [CodeMirror 6](https://codemirror.net). The live
  preview is a `ViewPlugin` that walks the Lezer Markdown tree and paints decorations over the
  raw text, revealing the markup only on the caret's line
  ([`src/editor/livepreview.ts`](src/editor/livepreview.ts)). Formatting commands are a small
  shared registry ([`src/editor/format.ts`](src/editor/format.ts)) used by the keymap, the
  native menu, the palette, and the selection toolbar alike.
- **Backend:** Rust ([Tauri 2](https://tauri.app)) for file I/O, crash snapshots, the native
  menu, and Finder file-association routing ([`src-tauri/src/lib.rs`](src-tauri/src/lib.rs)).

## Roadmap

- Reload prompt when the open file changes on disk
- Tables, inline images, and code syntax highlighting in live preview
- PDF / HTML export
- Windows & Linux builds; notarized macOS releases

## License

Code is [MIT](LICENSE) © Eugene Wong. Bundled iA Writer fonts are under the
[SIL Open Font License](src/fonts/LICENSE.md).
