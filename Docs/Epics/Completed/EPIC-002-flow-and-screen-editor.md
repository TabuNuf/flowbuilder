# EPIC-002: Flow and screen editor

In short: Tabu can build a full user flow, open its generated screens, add wireframe components, and click through the flow, switching between flow and screens at will.
Why it exists: Asked for by Tabu on 2026-12-06 in the interview that scoped the tool; it replaces drawing flows and wireframes separately. The UI Toolkit export is a later epic.

Status: Done
Closed: 2026-12-06
Design: Design.md, all sections
Source: interview brief, 2026-12-06

## Findings

1. `[design]` **Electron desktop app, no terminal** `Decided`
   - Decided: an Electron app starts the Node server (no runtime dependencies) on 127.0.0.1 on a free port and shows the page in its own window; quitting the app stops the server. `npm run dist:mac` builds `Flow Builder.app`. Replaces the AppleScript applet first planned.
2. `[design]` **Flow with three node types** `Decided`
   - Decided: circle = user action, rectangle = screen, diamond = condition. An action leaves one screen and leads to one screen or condition. Nodes are added, dragged, renamed, connected and deleted on a canvas that pans and zooms.
3. `[design]` **Flow generates the screens** `Decided`
   - Decided: each screen node has a screen; each action leaving it puts a button labelled with the action's name on it. The button can be moved, restyled and changed; removing the action removes it.
4. `[design]` **Generated element type and deletion** `Decided`
   - Decided: a generated element can change to another clickable type (button, positive, negative, toggle, checkbox, list item, card) but cannot be deleted while its action exists; renaming the action renames it.
5. `[design]` **Component palette and patterns** `Decided`
   - Decided: low-fidelity grey components (button, positive, negative, toggle, checkbox, dropdown and the other basics in Design.md, Screens) and patterns (popup and the others listed there), dragged onto a screen, moved, resized, relabelled, deleted.
6. `[design]` **Canvas size presets** `Decided`
   - Decided: per screen, 1920 × 1080 by default, also 1280 × 720 and 390 × 844.
7. `[design]` **Conditions as named true/false states** `Decided`
   - Decided: values set by hand in play are saved with the flow until changed; an action can set conditions to true when clicked; a diamond follows its true or false exit by the current value.
8. `[design]` **Play mode and switching** `Decided`
   - Decided: play starts at the start screen or the selected screen, follows actions and conditions, has a back control; switching modes keeps the current screen selected and highlighted.
9. `[design]` **Bin for deleted screens** `Decided`
   - Decided: a deleted screen goes to a bin with its layout and outgoing actions and can be restored; links to nodes that no longer exist are dropped.
10. `[design]` **History and undo** `Decided`
    - Decided: every change is recorded; undo and redo, and a history panel listing changes by name. Kept for the session only, not saved in the file.
11. `[design]` **Flow files** `Decided`
    - Decided: new, save, open, export. One JSON file per flow in `Flow Builder` in the user's Documents folder; export saves a copy through the system save dialog. The file names everything plainly so a later export can produce a framework Claude maps onto a project's UI Toolkit components.
12. `[design]` **Windows build** `Decided`
    - Decided: `npm run dist:win` builds an unsigned Windows 10 and 11 installer of the same app, on the Mac. Shortcuts use Ctrl on Windows where macOS uses Cmd, and flow file names refuse what Windows refuses.

## Tasks

- [x] T-002.1 Scaffold the Node server, test runner and boundary test (done when: npm test passes, including the boundary test and its own proof that it catches a forbidden import)
- [x] T-002.2 Electron shell and macOS app (done when: npm run dist:mac builds Flow Builder.app; opening it shows the page in its own window and quitting leaves no server process; npm test passes)
- [x] T-002.3 Build the page shell with mode bar and colour tokens (done when: The page shows a top bar with Flow, Screens and Play and a File menu placeholder; npm test passes including the token test)
- [x] T-002.4 Domain: the flow graph and its rules (done when: Unit tests cover adding, linking, renaming, moving and deleting nodes, the link rules, the bin and JSON round trip; npm test passes)
- [x] T-002.5 Domain: screens generated from the flow, component and pattern catalogues (done when: Unit tests show a new screen node gets a screen, a new action a labelled button, a rename relabels it and a removal removes it; npm test passes)
- [x] T-002.6 Domain: editor facade with named commands, undo and redo (done when: Unit tests show every command can be undone and redone, history lists labels, and jumpTo restores an earlier state; npm test passes)
- [x] T-002.7 Store and API for flow files in the flows folder (done when: API tests list, save and load a flow in a temp folder and refuse ../x, an absolute path, a hidden name, a Windows reserved name and a wrong extension; npm test passes)
- [x] T-002.8 File menu: new, save, open and export (done when: From the page a flow can be made, saved with Cmd-S (Ctrl-S on Windows), reopened from the list and exported through the save dialog; npm test passes)
- [x] T-002.9 Flow canvas: add, drag, rename and delete nodes, pan and zoom (done when: In Flow mode the three node shapes can be added from a toolbar, dragged, renamed in place and deleted, and the canvas pans and zooms; npm test passes)
- [x] T-002.10 Flow canvas: connect nodes and show links (done when: Dragging from one node to another creates a link the domain allows, shows the domain's reason when not, and condition exits are labelled true and false; npm test passes)
- [x] T-002.11 Screen editor: screen list, canvas and generated elements (done when: In Screens mode each screen node has a screen showing its action buttons, which can be selected, moved, resized and changed in type; npm test passes)
- [x] T-002.12 Component palette with every basic wireframe component (done when: Every component in Design.md, Screens can be dragged from the palette onto a screen, relabelled and deleted, and renders as a grey low-fi wireframe; npm test passes)
- [x] T-002.13 Patterns: popup, dialogs, bars, lists and toast (done when: Every pattern in Design.md, Screens inserts its group of components in one undo step and each piece can then be edited alone; npm test passes)
- [x] T-002.14 History and bin panels with keyboard undo (done when: Cmd-Z and Shift-Cmd-Z (Ctrl on Windows) undo and redo in every mode, the history panel lists changes and returns to one on click, and the bin restores a deleted screen with its layout; npm test passes)
- [x] T-002.15 Conditions: list, values and actions that set them (done when: The flow lists every condition name used, an action's properties can set conditions to true, and condition values are saved in the file; npm test passes)
- [x] T-002.16 Play mode: click through the flow (done when: Play starts at the start or selected screen, linked elements follow their action through conditions to the next screen, back works, a dead end shows a note, and switching to Flow highlights the current screen; npm test passes)
- [x] T-002.17 Check in play (done when: Every check is confirmed, or its failure is a task in this epic)
- [x] T-002.18 Build the Windows installer (done when: npm run dist:win writes a Windows installer (or the zip fallback) to dist/; npm test passes)
- [x] T-002.19 Named editor commands replace run() in page modules (done when: No module in web/ calls editor.run; every former call is a named Editor command with unit tests; run is off the Editor's public surface in Architecture.md and the class diagram; npm test passes)
- [x] T-002.20 Shell surface, typing check and Electron hardening (done when: web/shell/index.js exports what Architecture.md lists; flow and screen editors use the shell's isTyping; Electron denies permission requests, guards the navigation URL parse and opens outside links in the system browser; npm test passes)

Added with `doit add`, never by hand (`01-Tasks.md`, The board): a short title, the spec in the description, a Claude task's agent, model and effort in its fields (Tasks, A task for Claude). The last one is "Check in play" for Tabu, when there is anything to check; the last build task blocks it.

## Test plan

- Batch A: T-002.1, .2, .18, .3 (scaffold, Electron shell, Windows installer, web shell and tokens): development
- Batch B: T-002.4 to .7 (domain flow, screens, history and bin, store and API): development
- Batch C: T-002.8 to .10 (file menu, flow canvas, connections): development
- Batch D: T-002.11 to .13 (screen editor, palette, patterns): development
- Batch E: T-002.14 to .16 (history and bin panels, conditions, play): development
- Performance: none
- Check in play: T-002.17

## Notes

Decisions and deviations, newest first.

- 2026-12-06: Close smoke check in a browser (npm start, scratch flows folder): the mode container had no height, so every canvas was invisible; fixed in its own commit. After it, adding, dragging and linking nodes, Screens with a generated button and a pattern, Play with a dead-end note, Cmd-Z and the History panel all worked. Seen: new nodes all land at the view centre, on top of each other. Audit category has no tests yet (0 run).
- 2026-12-06: Batch E. The wireframe renderer moved to web/wireframe/, the one shared lower page module the boundary test allows. Decided by the builder, written into Design.md for Tabu to confirm: a dead end changes no conditions; only the clicked action sets conditions, not actions passed through; a loop counts as a dead end. Unused condition names stay listed, greyed, with Remove. Unchecked in play: panel layout, Play scaling, the Flow side panel, the Flow highlight on switching modes.
- 2026-12-06: Batch D. The selected screen moved off the Editor into web/selection/ (in T-002.11). Pattern pieces share a groupId: a click selects the group, a double-click one piece. The popup has a backdrop component outside the palette. Wireframe styles in web/wireframe.css with --wire-* role tokens. Unchecked in play: drag and resize, palette drag, scale to fit, how wireframes look, double-click.
- 2026-12-06: Batch C. Export is a page download that Electron's will-download handler turns into the save dialog (no preload); under npm start it is a browser download. Name prompts are <dialog> modals (Electron has no window.prompt). A condition's first exit is true, the second false, swappable from the link's menu. The shared selected screen was put on the Editor as editor.selectedScreenId; batch D moves it into a page module. No beforeunload guard for unsaved changes. Unchecked in play: dialogs, Cmd-S, save dialog, canvas drawing, drag, wheel zoom, link handles.
- 2026-12-06: Batch B. A condition exit may lead to an action (Design.md, Flow); the one-screen rule applies to links from screens. Flow names are flat (no folders). Saves write a dot-named temp file and rename. FLOWBUILDER_FLOWS overrides the flows folder for tests and hand checks. A refused command returns {ok:false, reason} and is not recorded. History capped at 200 entries. Nothing empties the bin yet.
- 2026-12-06: Batch A. npm blocked Electron's install script, so the binary was fetched once with `node node_modules/electron/install.js`; a fresh clone needs the same. Windows built as NSIS on the Mac without Wine, no zip fallback. web/events/ (a small event bus) added for the page. Unchecked in play: the top bar and File menu, the app window, the Windows installer.
- 2026-12-06: Tabu accepted findings 4 and 6, the session-only history in 10 and the flows folder in 11 as written; set Active beside the rolling bug epic EPIC-001 (no tasks) on Tabu's yes. Standard up to date at 9e61abb.

- 2026-12-06: Electron chosen over Tauri, for macOS and Windows, on Tabu's decision. The Node server moves into Electron unchanged; Tauri would need it rewritten in Rust or shipped as a sidecar. Finding 1, T-002.1, .2, .3, .7, .8, .14 and .17 changed; T-002.18 added and ordered after .2.

- 2026-12-06: Findings 4 and 6, the session-only history in 10 and the flows folder in 11 are the planner's calls, made to fill gaps in the brief. Tabu confirms or changes them before the epic goes Active.

## Close audit

Audit of `git diff 66dd041^ HEAD` on 2026-12-06 against Architecture.md, Core/03-Design.md, App/README.md, ProjectStandards.md and Deviations.md. Development 222 of 222; Audit category has no tests yet (0 run). Held: Electron window security, server on 127.0.0.1 with the Host/Origin guard, flow name checks, isMod as the only modifier read, no literal colours, only web/wireframe shared between page modules.

- Fix now: page modules changed state through `editor.run(label, fn)` with the live graph (web/play/session.js, web/flow-editor/controller.js, web/screen-editor/controller.js and edits.js), a rule in a view. Went to T-002.19.
- Fix now: web/shell's public surface disagreed with Architecture.md's Modules row; flow and screen editors re-implemented the typing check (missing select). Electron points folded in: no permission request handler, an unguarded URL parse in will-navigate, outside links not opened in the browser as Architecture.md says. Went to T-002.20.
- Fix now: the mode container had no height, so no canvas showed; found in the browser smoke check, fixed in 04d0877.
- Fix before release: no size guard, src/domain/flow/index.js with two reasons to change, web/flow-editor/controller.js and web/styles.css near the limit; fitScale written twice and the notice three times; mode-changed and screen-selected emitted with no listener; bin/server.js hard-codes ~/Documents; src/domain/history/ named off its job; GROUPS and RENDERERS unfrozen. Went to EPIC-003, T-003.1 to .3.
- Deliberate: web/ imports pure functions and frozen catalogues from domain modules other than the Editor (navigate, conditionEntries, file name check, COMPONENTS, PATTERNS). Tabu chose the recommendation: written into Architecture.md, Layers, that the page may import pure functions and frozen constants from a domain module's index.js and changes state only through the Editor.

## For the standard

- ProjectStandards.md, Checking the page: a browser walk of the main path at an epic's close, with a scratch data folder. Named to Tabu for the App layer: DOM-free tests miss layout.
- ProjectStandards.md, Install: fetch Electron's binary by hand when npm blocks its install script.
