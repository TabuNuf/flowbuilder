# EPIC-010: Conformance

In short: the drift the EPIC-009 close audit found, fixed before the next release.
Why it exists: the EPIC-009 audit, 2026-12-06, found a shared module styled by another module's stylesheet and a colour check written twice; neither breaks a rule outright yet.

Status: Active
Design: none (Architecture.md, Docs/ProjectStandards.md)

## Findings

1. `[drift]` **Colour rows styled by the Screens stylesheet** `Decided`
   - Seen: web/colour-field/index.js and web/flow-editor/colour-panel.js use se-colour, se-none, se-field and se-field-label, styled only in web/screen-editor/screen-editor.css (EPIC-009 audit).
   - Decided: web/colour-field/ gets its own colour-field.css with neutral class names, linked from web/index.html; both editors use them.
2. `[drift]` **The #rrggbb check written twice** `Decided`
   - Seen: cleanColour in src/domain/flow/colours.js and the colour check in src/domain/screens/layout.js (EPIC-009 audit).
   - Decided: screens imports cleanColour from the flow domain's index.js (screens sits above flow).
3. `[drift]` **Panel classes styled by the Screens stylesheet** `Decided`
   - Seen: flow-editor properties and link properties, bin, conditions and history panels use se-heading, se-field, se-field-label, se-empty and se-note, styled only in web/screen-editor/screen-editor.css (found building T-010.1).
   - Decided: a lower page module web/panel/ owns panel.css with panel- class names, linked from web/index.html; every page module uses them, Screens included.

## Tasks

- [x] T-010.1 Colour field owns its stylesheet (done when: web/colour-field/colour-field.css styles the colour rows and no colour-field or flow-editor code uses an se- class; npm test passes)
- [x] T-010.2 Screens reuses the flow domain's colour check (done when: src/domain/screens/layout.js holds no #rrggbb check of its own and imports cleanColour from the flow domain; npm test passes)
- [x] T-010.3 Panel classes move to a shared panel stylesheet (done when: no file outside web/screen-editor/ uses an se- class, web/panel/panel.css styles the panel- classes and is linked from web/index.html; npm test passes)

## Test plan

- Batch A: T-010.1 and .2 (web/colour-field, web/flow-editor, web/screen-editor, src/domain/screens): development
- Performance: none
- Check in play: none

## Notes

Decisions and deviations, newest first.

- 2026-12-07: T-010.3 covers the se- classes named in the T-010.1 note below: they are now panel- classes in web/panel/panel.css.
- 2026-12-07: T-010.1 renamed only the colour rows (colour-field, colour-panel) to cf-. Flow editor's properties and link panels still use se-field, se-heading, se-note, se-empty from screen-editor.css; that is wider than finding 1 and is left for a later task.

## Close audit

## For the standard
