# EPIC-012: Conformance

In short: the drift the EPIC-011 close audit found, fixed before the next release.
Why it exists: the EPIC-011 audit, 2026-12-07, found the Screens controller near the 300-line line without an entry among the known hubs.

Status: Done
Closed: 2026-12-08
Design: none (Architecture.md, Known hubs)

## Findings

1. `[drift]` **ScreenController near the size line** `Decided`
   - Seen: web/screen-editor/controller.js is 277 lines after EPIC-011; Architecture.md, Known hubs lists none and test/size.test.js holds no entry for it.
   - Decided: split it below 230 lines (the canvas gestures or the panel commands into their own file), with no behaviour change.

## Tasks

- [x] T-012.1 Split ScreenController below 230 lines (done when: web/screen-editor/controller.js is under 230 lines with no behaviour change; npm test passes)

## Test plan

- Batch A: T-012.1 (web/screen-editor): development
- Performance: none
- Check in play: none
- Close run 2026-12-08: Development 449 of 449; npm run test:audit ran no tests (the project has none yet).

## Notes

Decisions and deviations, newest first.

## Close audit

- Nothing found: web/screen-editor/property-edits.js imports only within its module and from the screens entry; controller.js is 229 lines, property-edits.js 79; the class diagram names PropertyEdits.

## For the standard

nothing
