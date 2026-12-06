# EPIC-001: Bugs (rolling)

In short: bugs and small requests Tabu met while using Flow Builder outside an epic.
Why it exists: single reports from 2026-12-06 (a needless canvas scrollbar, no light theme inside the app) that did not warrant an epic each.

Status: Done
Closed: 2026-12-06
Design: Design.md, sections Files (Settings), Screens, Play

## Findings

1. `[design]` **Settings in the File menu, with Appearance** `Decided`
   - Seen: the app can only follow the system's light or dark mode; Tabu asked for a way back to light inside the app, 2026-12-06.
   - Cause: the tokens already support `data-theme` on the root, but nothing sets it.
   - Decided: File, Settings opens a dialog whose one option is Appearance (System, Light, Dark), saved for the app, as in Design.md, Files, Settings.

## Tasks

- [x] T-001.1 Screens and Play canvas shows a 2 px horizontal scrollbar (done when: Under npm start, the canvas wrap in Screens and Play has no horizontal scroll at any window width; npm test passes)
- [x] T-001.2 Settings in the File menu, with Appearance: System, Light or Dark (done when: tests cover the settings API round trip, a bad value falling back to System, and the settings file not listed as a flow; under npm start, Light survives a reload with the system dark; npm test passes)
- [x] T-001.3 No needless scrollbar under the Play and Screens canvas (done when: Play and Screens show no scrollbar when the screen fits; npm test passes)

## Test plan

## Notes

Decisions and deviations, newest first.

## Close audit

- Tests: Development 369 pass, 0 fail (with EPIC-007 on main). Audit category: no tests yet (0 run).
- Architecture: the settings store, API and dialog are in Architecture.md's module table and class diagram; root.js passes the store in; nothing broke a boundary rule.
- Fix before release: `readBody` and `MAX_BODY` are written twice, in src/server/flows.js and src/server/settings.js. A task in the next conformance epic.
- T-001.3's canvas sizing in web/screen-editor/index.js was replaced by EPIC-007's zoom view (T-007.8); Play keeps it.

## For the standard

Nothing.
