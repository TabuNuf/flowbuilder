# EPIC-013: Project standards

In short: A right-clicked element becomes its type's standard for every flow in the flows folder, and placed elements of that type follow its style except the settings they set themselves.
Why it exists: Tabu asked on 2026-12-08 to set the base components of a project from a component on the canvas; today "Use as default for <type>" keeps layout and colours per flow, and only elements added afterwards take them.

Status: Active
Design: Design.md, sections Screens (Standards, Element menu, Palette), Files (Library), Data
Order: after EPIC-012

## Findings

1. `[design]` **Placed elements follow their type's standard** `Decided`
   - Seen: changing a type default leaves every placed element as it was; each element stores its whole style, catalogue size included.
   - Decided: an element stores only its own settings. A setting resolves as UI Toolkit default, catalogue size, standard, own. Changing a standard is one undo step and redraws every element that follows it. When a flow opens, an own setting equal to what it would inherit is dropped.
2. `[design]` **A standard holds label, items and children** `Decided`
   - Seen: a default holds layout and colours only, so a button with an icon inside cannot be the standard.
   - Decided: the standard also stores label, items and children. A new palette element starts with them; a generated button gets the children and its action's name. They are starting content, not linked.
3. `[design]` **Standards belong to the flows folder** `Decided`
   - Seen: defaults are saved in one flow file, and a new flow starts from the catalogue.
   - Decided: `.flowbuilder-library.json` in the flows folder holds the standards, written at once on every change, undo included. New flows start with it. Opening a flow: the library wins per type, and types only the flow has are added to it. Old `defaults` in a file come in as standards with style only. The flow file keeps a copy of the standards it uses, so it describes itself for the export.
4. `[design]` **The element menu and panel show the standard** `Decided`
   - Seen: the menu offers "Use as default" and "Reset default"; the panel greys only UI Toolkit's defaults.
   - Decided: the menu offers Set as standard for <type>, Reset to standard (when the element has own settings beyond position and offsets), Reset standard for <type> (when one is set). The panel greys a value that comes from the catalogue or standard, shows own values plain, and an emptied field or None follows the standard again.
5. `[design]` **The palette draws the standard** `Decided`
   - Seen: palette pictures always draw the catalogue component.
   - Decided: each component's picture is drawn from its standard when one is set, children included.

## Tasks

- [x] T-013.1 Elements store own style and follow their type's standard (done when: npm test passes with tests showing a placed element restyled by a standard change, an own setting kept, and an old file's defaults loaded as standards)
- [x] T-013.2 Standards hold label, items and children for new elements (done when: npm test passes with tests for a palette element and a generated button starting with the standard's children)
- [x] T-013.3 Library file and API for the project's standards (done when: npm test passes with store and server tests for reading, writing and refusing a bad library)
- [x] T-013.4 Page keeps the library and the open flow's standards in step (done when: npm test passes with tests for adopt on open (library wins, new types added) and a write after a standard change and its undo)
- [x] T-013.5 Element menu and panel show standard and own settings (done when: npm test passes with tests for the menu items per case and greyed versus plain panel fields)
- [x] T-013.6 Palette pictures draw each component's standard (done when: npm test passes with a test that a thumbnail uses the standard's label and children)
- [ ] T-013.7 Check in play (done when: Every check is confirmed, or its failure is a task in this epic)

Added with `doit add`. The last one is "Check in play" for Tabu; the last build task blocks it.

## Test plan

- Batch A: T-013.1 to .3 (src/domain/screens, src/domain/editor, src/store, src/server): development
- Batch B: T-013.4 to .6 (web/library new, web/main.js, web/screen-editor, web/wireframe): development
- Performance: none
- Check in play: T-013.7

## Notes

Decisions and deviations, newest first.

- 2026-12-08: page walk on a scratch flows folder: the library was applied at start (new buttons greyed at its width), an own width showed plain, the menu showed Reset to standard only once the element had an own setting, Set as standard restyled the other button and wrote the library, and Cmd-Z wrote it back. No console errors.
- 2026-12-08: a standard change marks the open flow unsaved, because its copy of the standards changed; Design.md Files, Library now says so (T-013.4).
- 2026-12-08: a failed library read turns library writes off for the session, so the file is never overwritten with only the open flow's standards (T-013.4).
- 2026-12-08: setting or clearing a standard re-prunes every screen: the element made the standard follows it, and after Reset standard it falls back to the catalogue; undo restores it (T-013.1).

- 2026-12-08: None on a colour clears the element's own colour, so with a standard colour set an element cannot go back to the component's own drawing except by setting a colour of its own. Accepted for now.
- 2026-12-08: named variants (a "Save as component" palette entry such as "Menu button" under Button) are left for a later epic.

## Close audit

- src/domain/screens/index.js at 286 of 300 lines: fix before release; the next change to it moves sync and element lookup out first.
- `Editor.state()` builds resolved trees on every call, about 0.5 ms at 500 elements and 1.5 ms per edit: deliberate for now; the project has no Performance tests yet to hold it.
- The load event's `state` is taken before the library adopt: deliberate; the rule below covers it.
- Audit and Performance categories: the project has no tests in either, so both runs pass empty.

## For the standard

- Page events: a listener reads `editor.state()`, not `event.state`, written into Docs/ProjectStandards.md.
