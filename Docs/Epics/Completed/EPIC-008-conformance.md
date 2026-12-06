# EPIC-008: Conformance

In short: the drift the EPIC-001 and EPIC-007 close audits found, fixed before the next release.
Why it exists: both audits, 2026-12-06, found helpers written twice and four files at the 300-line limit; none breaks a rule yet.

Status: Done
Closed: 2026-12-06
Design: none (Architecture.md, Docs/Standard/Core/03-Design.md)

## Findings

1. `[drift]` **Four hubs at the 300-line limit** `Decided`
   - Seen: web/screen-editor/controller.js 300, src/domain/flow/index.js 300, web/flow-editor/controller.js 299, src/domain/screens/index.js 283 (EPIC-007 audit).
   - Decided: name them as known hubs in Architecture.md, each with its next split, and give test/size.test.js the per-file list 03-Design.md asks for.
2. `[drift]` **Viewport helpers written twice** `Decided`
   - Seen: `zoomKey`, `wheelFactor` and `panBy` in both web/flow-editor/ and web/screen-editor/ (EPIC-007 audit).
   - Decided: one lower page module both editors import, as web/wireframe/ sits below them; Architecture.md changes to match.
3. `[drift]` **Node minimums copied into the page** `Decided`
   - Seen: `MIN_SCREEN`, `MIN_ACTION`, `MIN_CONDITION` in web/flow-editor/geometry.js repeat src/domain/flow/linkrules.js (EPIC-007 audit).
   - Decided: the page imports them from the flow domain's index.js.
4. `[drift]` **The request body reader written twice** `Decided`
   - Seen: `readBody` and `MAX_BODY` in src/server/flows.js and src/server/settings.js (EPIC-001 audit).
   - Decided: one `readBody(req, maxBytes)` in src/server/, each API passing its own limit.

## Tasks

- [x] T-008.1 Name the four hubs and give each its split (done when: Architecture.md lists the four hubs with their next split; test/size.test.js holds a per-file limit list; npm test passes)
- [x] T-008.2 One shared viewport module for Flow and Screens (done when: zoomKey, wheelFactor and panBy exist once, imported by both editors; Architecture.md shows the module; npm test passes)
- [x] T-008.3 Flow page imports the node minimums from the domain (done when: web/flow-editor/geometry.js holds no copy of MIN_SCREEN, MIN_ACTION or MIN_CONDITION; npm test passes)
- [x] T-008.4 One request body reader for the server APIs (done when: readBody exists once in src/server/, flows and settings each pass their own limit; npm test passes)

## Test plan

- Batch A: T-008.1 to .4 (web/flow-editor, web/screen-editor, a new shared page module, src/server, test/size.test.js, Docs/Architecture.md): development
- Performance: none
- Check in play: none

## Notes

Decisions and deviations, newest first.

- 2026-12-06: T-008.1 also fails the size test when a hub entry is stale or its file drops under 250 lines. T-008.2 counts web/viewport/ as a lowest page module in the boundary test; its import put web/flow-editor/controller.js at 300 lines (EPIC-009 splits it). T-008.3 made two tests import geometry.js after helpers/web.js, since it now imports /domain/. T-008.4 gives settings the code 'too-large' too.

## Close audit

Diff 61a1b36..17093a1 read against Architecture.md, 03-Design.md and Deviations.md, 2026-12-06. Development 370 of 370; no Audit tests exist yet.

- web/flow-editor/controller.js at 300 lines, web/screen-editor/controller.js 300, src/domain/flow/index.js 300: fix before release, and EPIC-009 splits all three before adding to them (its first tasks).
- web/flow-editor/geometry.js keeps an empty line where the constants were: deliberate, too small to file.
- Nothing else found.

## For the standard

- ProjectStandards.md, Tests: a test of a page module that imports /domain/ imports it after test/helpers/web.js. Project-specific (the server's /domain/ route); nothing for ClaudeStandards.
