# EPIC-003: Conformance

In short: The code drifts back to the architecture before the first release: no duplicated helpers, no class near its size limit, the flows folder and the Electron window set up as the docs say.
Why it exists: The EPIC-002 close audit, 2026-12-06, found drift that breaks no rule outright; it collects here as "fix before release" (`Docs/Standard/Core/01-Tasks.md`, The conformance epic).

Status: Done
Closed: 2026-12-06
Design: Architecture.md, all sections
Order: after EPIC-005
Source: EPIC-002, Close audit
Related: EPIC-002 Flow and screen editor

## Findings

1. `[design]` **Size guard and splits** `Decided`
   - Seen: no guard test on file length; src/domain/flow/index.js 275 lines with two reasons to change (graph and link rules, condition values), web/flow-editor/controller.js 267, web/styles.css 313.
   - Decided: a guard test fails on a source file over 300 lines; condition values move out of FlowGraph; styles split per page module.
2. `[design]` **Helpers written more than once** `Decided`
   - Seen: fitScale in web/play/layout.js and web/screen-editor/geometry.js; the toast/notice in web/files/dialog.js, web/flow-editor/chrome.js and web/screen-editor/panels.js.
   - Decided: one fitScale in web/wireframe/; one notice in a small shared page module the root passes in.
3. `[design]` **Events nobody listens to** `Decided`
   - Seen: mode-changed (web/shell) and screen-selected (web/selection) are emitted, nothing calls events.on.
   - Decided: drop them, or write in Architecture.md who will listen and why.
4. `[design]` **Flows folder hard-coded in bin/server.js** `Decided`
   - Seen: bin/server.js builds ~/Documents/Flow Builder itself, against ProjectStandards.md, Desktop app.
   - Decided: the default flows folder comes from one function in src/root.js that both bin/server.js and electron/main.js use (Electron passing app.getPath('documents')).
5. `[design]` **Module name and frozen tables** `Decided`
   - Seen: src/domain/history/ holds the Editor facade; GROUPS (web/screen-editor/palette.js) and RENDERERS (web/wireframe/render.js) are exported unfrozen.
   - Decided: rename the module to src/domain/editor/; Object.freeze both tables.

## Tasks

- [x] T-003.1 Size guard test and the splits it needs (done when: A guard test fails on a source file over 300 lines; condition values live outside FlowGraph; styles are split per page module; npm test passes)
- [x] T-003.2 One fitScale and one notice (done when: fitScale exists once in web/wireframe; one notice module is passed in by web/main.js; npm test passes)
- [x] T-003.3 Unheard events, flows folder default, module name, frozen tables (done when: No event is emitted without a listener or a reason in Architecture.md; bin/server.js and electron/main.js get the flows folder from one root function; the Editor module is src/domain/editor/; GROUPS and RENDERERS are frozen; npm test passes)
- [x] T-003.4 Remove the grey tokens nothing reads since the paper look (done when: No token in web/tokens.css is unread by web/; npm test passes)
- [x] T-003.5 Check in play (done when: The notice and the flows folder behave in the built app)

Added with `doit add`, never by hand (`01-Tasks.md`, The board): a short title, the spec in the description, a Claude task's agent, model and effort in its fields (Tasks, A task for Claude). The last one is "Check in play" for Tabu, when there is anything to check; the last build task blocks it.

## Test plan

- Batch A: all tasks (domain, page modules, root): development
- Performance: none
- Check in play: none

## Notes

Decisions and deviations, newest first.

- 2026-12-06: the three notices now share one look, fixed at the bottom of the window (T-003.2). Checked in Tabu's Check in play task.
- 2026-12-06: web/events/ stays unused as the bus for the first shared fact; Architecture.md says so (T-003.3). The shell and selection no longer take events, and the tests no longer pass it.
- 2026-12-06: Check in play task added after all: the notice look and the Electron flows folder change what Tabu sees.
- 2026-12-06: set Active on Tabu's ask; built in one batch.
- 2026-12-06: opened from the EPIC-002 close audit. Stays Planned while it collects; set Active before the first release.

## Close audit

- Development: 325 pass, 0 fail. Audit category: no tests yet (0 run).
- Architecture: test/size.test.js and test/boundaries.test.js pass; no file in src, web, electron or bin over 300 lines; no duplicated helper left of the two named.
- Page walk (ProjectStandards, Checking the page): Flow add and name, Screens, Play, Cmd-Z work; ten stylesheets load; no console errors.
- Found, not caused here: Play and Screens show a 2px horizontal scrollbar under the canvas, because web/play/index.js and web/screen-editor/index.js size the canvas from getBoundingClientRect, which counts the pane's border. A rolling bug for EPIC-001, not a conformance item.  Fixed as T-001.3.

## For the standard

- A guard test on file length (over 300 lines fails) keeps the size rule from drifting; every stack layer could ship one. Named to Tabu.
