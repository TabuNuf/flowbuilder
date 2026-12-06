# EPIC-001: Bugs (rolling)

In short: <the goal in one sentence>
Why it exists: <what was seen, when, and what replaces it>

Status: Active
Design: Design.md, section <name>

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

## For the standard
