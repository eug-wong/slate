# Changelog

All notable changes to Slate are documented here. Versions follow [SemVer](https://semver.org).

## [1.1.2] — 2026-06-13

### Fixed
- Night-mode text selection no longer shows a blinding light-mode highlight; it now uses the
  warm theme selection color in both themes.
- Replaced the default scrollbar (chunky track + arrow buttons that shifted the centered text
  when it appeared) with a thin, embedded thumb; `scrollbar-gutter` keeps text from shifting.

## [1.1.1] — 2026-06-13

### Fixed
- Window could only be dragged when activating from another window. The title strip now drags
  reliably even when focused (explicit `startDragging`; double-click maximizes).

### Added
- Tab / Shift-Tab nest and un-nest list items.

## [1.1.0] — 2026-06-13

### Added
- Discoverable formatting: a command registry powering keyboard shortcuts (⌘B/⌘I/⌘E, headings,
  lists, quote, link), a native macOS **Format menu**, palette entries, and a **⌘/ cheatsheet**.
- A contextual **selection toolbar** (B / I / code / link / H) above a non-empty selection.
- Persistent status bar showing the current filename + unsaved dot + word count.
- Larger, reliable window drag handle.

## [1.0.0] — 2026-06-13

### Added
- Hybrid live preview built on CodeMirror 6 — the document stays raw Markdown; decorations
  render it inline and the caret's line reveals the source. No round-trip risk.
- Warm **Paper** / **Night** themes with the bundled iA Writer Quattro & Mono typefaces.
- Node-scoped reveal, Cmd-click links, smooth caret, and a no-flash launch.
- Files & trust: open/save/save-as, autosave for named files, and a crash snapshot.
- Finder "Open With" support and a single-file, chromeless window.
- App icon, README, and a packaged `.dmg`.
