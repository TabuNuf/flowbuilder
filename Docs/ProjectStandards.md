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

## Checking the page

- At an epic's close, before the Check in play task goes to Tabu, the coordinator starts the server with a scratch flows folder (`FLOWBUILDER_FLOWS=<scratch> node bin/server.js`), opens the page in a browser and walks the main path once: add and link nodes, Screens, Play, Cmd-Z.
  Why: in EPIC-002 every canvas had zero height while 222 DOM-free tests passed; one look found it.

## Page input

- A canvas that redraws on a press (Flow, Screens, Play) never relies on `click` or `dblclick`: the controller detects a click and a double-click (two presses on the same item within 500 ms, no drag between) from pointer events itself.
  Why: in EPIC-004 the press replaced the element under the pointer, so Electron sent neither event and double-click rename never worked in the built app while every test passed. In EPIC-009 Play's slider redrew on its press and a linked slider never followed its action, found only by the close audit.

## Design doc

- A Design.md line that a test parses (the palette list in Screens, read by test/catalogue.test.js) changes in the same commit as the code it describes. A design change ahead of the code is written beside that line, not into it.
  Why: in EPIC-005 planning, adding Group to the palette list before the code had it failed the suite before the first build.

## Page styles

- Each page module owns its stylesheet beside its code (`web/<module>/<module>.css`), linked from `web/index.html`; `web/styles.css` holds only the page base and `web/tokens.css` the tokens.
  Why: in EPIC-003 one shared styles.css had grown to 380 lines across every mode, past the size limit, and a module could not be removed with its look.
- A class a module's markup uses is styled by that module's own stylesheet or by a lower page module's (`web/panel/`, `web/colour-field/`), never by a sibling's; a shared class carries the lower module's prefix (`panel-`, `cf-`).
  Why: in EPIC-010 five modules were found using the Screens editor's `se-` classes, so removing Screens would have unstyled every panel.

## Shared page code

- Code two page modules both need (viewport maths, small helpers) goes in a lower page module both import, as web/wireframe/ sits below the editors; never a copy in each.
  Why: in EPIC-007 the sibling rule led the Screens zoom to copy Flow's viewport helpers, and the close audit had to file the copy as drift.

## Tests

- A test of a page module that imports `/domain/...` loads that module with a dynamic import after `test/helpers/web.js`, which maps the page's `/domain/` URLs to `src/domain/` for Node.
  Why: in EPIC-008 a static import of web/flow-editor/geometry.js failed once it imported the flow domain's minimums.

## Page events

- A listener on `editor.onChanged` reads `editor.state()`, never the event's `state`.
  Why: in EPIC-013 the library adopts its standards inside the load event, so a listener added after it got a `state` from before the adopt.

## Install

- After `npm install`, when `node_modules/electron/dist` is missing, run `node node_modules/electron/install.js` once.
  Why: npm blocked Electron's install script in EPIC-002, so the binary was never fetched and `npm run app` and the dist builds failed.

## Changelog

- 2026-12-06: file created.
- 2026-12-06: Dependencies and Desktop app, from the Electron decision in EPIC-002.
- 2026-12-06: Checking the page and Install, from EPIC-002.
- 2026-12-06: Page input, from EPIC-004.
- 2026-12-06: Design doc, from EPIC-005.
- 2026-12-06: Page styles, from EPIC-003.
- 2026-12-06: Shared page code, from EPIC-007.
- 2026-12-06: Tests, from EPIC-008.
- 2026-12-06: Page input names Play, from EPIC-009.
- 2026-12-07: Page styles, shared classes, from EPIC-010.
- 2026-12-08: Page events, from EPIC-013.
