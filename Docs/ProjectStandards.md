# Project standards

This project's own rules. `Docs/Standard/` is a copy of ClaudeStandards and is never edited here. What this project adds to it, or does differently, is written in this file. Where the two differ, this file wins for this project, and the rule it replaces has a row in `Docs/Standard/Deviations.md`.
Why: a standard changed from inside each project slides, because every project sees it from its own context.

- Every rule has its why on the next line, under a heading for its subject.
- Nothing here is pushed to ClaudeStandards. A rule another project would need too is named to the designer, who decides whether it is written into the standard there. A rule that was is deleted here at the pull that brings it.
- A new rule gets a line in the Changelog at the end.

## Dependencies

- Electron and electron-builder are the project's only packages, both devDependencies pinned to exact versions. `src/` and `web/` import no package; the boundary test fails on a bare import outside `electron/`.
  Why: the server and page stay testable with the runtime's own test runner and no install, and an upgrade touches one folder.

## Desktop app

- The app is Electron, built per platform with electron-builder, unsigned: `npm run dist:mac` and `npm run dist:win`. It replaces the AppleScript applet of `Docs/Standard/App/README.md`, Decided so far.
  Why: Tabu wants a Windows build too, and the applet is macOS only; the Node server moves into Electron's main process unchanged, which Tauri would not allow without rewriting it in Rust.
- Keyboard shortcuts go through one helper in `web/shell/` that reads Cmd on macOS and Ctrl elsewhere. No module reads `metaKey` or `ctrlKey` itself.
  Why: one place to get the platform rule right.
- File paths are built with `node:path` and the flows folder comes from the root, never from a hard-coded `~/Documents`. Flow file names refuse Windows reserved names and characters as well.
  Why: the same file must save on macOS and Windows.

## Changelog

- 2026-12-06: file created.
- 2026-12-06: Dependencies and Desktop app, from the Electron decision in EPIC-002.
