# EPIC-005: Flex layout for screens

In short: Screens are built as flex layouts in UI Toolkit's model: an element tree where every element is relative or absolute and has the usual layout settings.
Why it exists: Tabu asked for it, 2026-12-06; it replaces fixed x, y placement and the first-free-slot buttons, and gives the later UI Toolkit export a layout that maps one to one.

Status: Done
Closed: 2026-12-06
Design: Design.md, section Screens
Order: before EPIC-003; EPIC-003 builds on it
Source: Tabu's request in chat, 2026-12-06, with four choices made the same day (every element a container, older files reflowed, drag to reorder and reparent, UI Toolkit's layout set)
Related: EPIC-003 Conformance (it will rename src/domain/history/ and move fitScale; built first, this epic works on the current names)

## Findings

1. `[design]` **A screen is an element tree** `Decided`
   - Seen: a screen is a flat list of elements with fixed x, y, w, h (src/domain/screens/index.js).
   - Decided: a screen holds a root container with nested children; every element, components included, can hold children. A component's own drawing sits behind its children. The file keeps style keys in UI Toolkit's camelCase names with USS values (`flexDirection: 'row'`, `justifyContent: 'space-between'`), and saves only values that differ from UI Toolkit's defaults.
2. `[design]` **Relative or absolute** `Decided`
   - Decided: each element is `relative` (default for a new one) or `absolute`, placed by left, top, right, bottom (auto, px or %) from its parent's edges.
3. `[design]` **UI Toolkit's layout settings** `Decided`
   - Decided: width, height, min and max (auto, px, %); direction, wrap, justify content, align items, align content; align self, grow, shrink, basis; margin and padding per side. UI Toolkit's defaults: column, align items stretch, grow 0, shrink 1. No gap. With nothing selected the panel shows the canvas size and the root's container settings.
4. `[design]` **Layer tree** `Decided`
   - Decided: beside the screen list, the element tree indented, each row marked relative or absolute; a click selects, a drag reorders or reparents.
5. `[design]` **Canvas gestures in a tree** `Decided`
   - Decided: a click selects the outermost element under the pointer below the current level, a double press steps one level in. Dragging a relative element shows an insertion line and drops into that container at that place; dragging an absolute one changes left and top on the 8 px grid. Corner handles set width and height in px. Arrows nudge absolute elements and move relative ones a place earlier or later. One undo step each.
6. `[design]` **Palette, group and patterns** `Decided`
   - Decided: a new "Group" component (empty container, dashed outline in Screens only). A dropped component goes where the insertion line shows; a clicked one becomes the last child of the selection or the root. Patterns become one element with children (popup: an absolute backdrop filling the screen with a centred panel), replacing `groupId`.
7. `[design]` **Generated buttons join the root's flow** `Decided`
   - Decided: a generated button is added as the last relative child of the screen root. Deleting an element deletes its subtree and is refused, with the reason, while a generated element is inside.
8. `[design]` **Older files are reflowed** `Decided`
   - Decided: a screen without a root (the old `elements` list) becomes, on open and on restore from the bin, relative children of the root in a column sorted by y then x, each keeping its w and h as px; the pieces of one old `groupId` go into one group in their place. Layouts change and are fixed by hand.

## Tasks

- [x] T-005.1 Screens domain: element tree, layout styles and tree commands (done when: Domain tests build a nested tree, set and refuse styles, place an element into another (refusing its own descendant), resize to px, remove a subtree (refused with a linked element inside), and round-trip it; npm test passes)
- [x] T-005.2 Reflow screens from older files into the tree (done when: A test opens an old-form flow file and a bin layout and finds relative children of the root sorted by y then x, sizes kept as px, one group per old groupId; npm test passes)
- [x] T-005.3 Group component and patterns as element trees (done when: Catalogue and pattern tests find a group component and every pattern inserted as one element with children, the popup backdrop absolute and filling the screen; npm test passes)
- [x] T-005.4 Editor commands for placing, styling and resizing tree elements (done when: History tests run placeElement, setElementStyle, resizeElement, nudge and removeElements, each one named undo step that undoes and redoes; npm test passes)
- [x] T-005.5 Wireframe renderer draws the element tree with flex styles (done when: Render tests find nested divs with the flex styles of each element, parts behind the children, absolute offsets, and the group outline only in edit mode; Play draws the same tree; npm test passes)
- [x] T-005.6 Screen editor measures element boxes and selects by tree level (done when: Controller tests with given boxes select the outermost element below the current level on a click and step one level in on a double press; the DOM side measures boxes after each render; npm test passes)
- [x] T-005.7 Canvas drag with insertion line, absolute offsets, resize and arrow keys (done when: Controller tests drag a relative element into another container at an index, drag an absolute one on the grid, resize to px and nudge or reorder with arrows, each one undo step; npm test passes)
- [x] T-005.8 Palette drops and clicks place components into the tree (done when: Controller tests drop a component and a pattern at an insertion point and click one to add as last child of the selection or the root, each one undo step; npm test passes)
- [x] T-005.9 Layer tree panel beside the screen list (done when: Panel tests list the tree indented with a relative or absolute mark, select by a click and reorder or reparent by a drag in one undo step; npm test passes)
- [x] T-005.10 Layout section in the properties panel (done when: Panel tests change position, offsets, size, container and item settings and margin and padding, each one setElementStyle; empty selection shows root settings; a bad length shows the reason; npm test passes)
- [x] T-005.11 Check in play (done when: Every check is confirmed, or its failure is a task in this epic)

Added with `doit add`, never by hand (`01-Tasks.md`, The board). The last one is "Check in play" for Tabu; the last build task blocks it.

## Test plan

- Batch A: T-005.1 to .4 (domain screens, the Editor's commands): development
- Batch B: T-005.5 to .7 (wireframe renderer, Play, screen editor measuring and canvas gestures): development
- Batch C: T-005.8 to .10 (screen editor palette, layer tree, layout panel): development
- Performance: none
- Check in play: T-005.11

## Notes

Decisions and deviations, newest first.

- 2026-12-06: build done, development 313 of 313, no skips; no Audit tests exist. Close walk in the browser passed (see the comment on T-005.11 for what it did not cover). Deviations, each in its task's comment: drops beside a sibling use an edge band (outer quarter, at most 16 px), a click with nothing at the selection's level tries the levels above, wrap-reverse is not handled in drop targets, the settings row pattern lost its divider, the root takes only container settings and padding.

- 2026-12-06: the page lets the browser's CSS flexbox lay the tree out (close to UI Toolkit's Yoga), and the screen editor reads each element's box back from the DOM for hit tests. The controller stays DOM-free: it gets the measured boxes as data.
- 2026-12-06: a component's drawing sits behind its children rather than flowing with them, so changing a button's direction never rearranges its own label. Tabu may change this at Check in play.
- 2026-12-06: each build task updates the class diagram and its Modules row in Architecture.md for what it changes, before its code (CLAUDE.md, Workflow 3).
- 2026-12-06: Tabu moved this epic before EPIC-003, so tasks work in src/domain/history/ (EPIC-003 renames it later). Active beside the rolling EPIC-001, which has no tasks. The standard was up to date (9e61abb3).
- 2026-12-06: planned from Tabu's request; the module names assume EPIC-003 has renamed src/domain/history/ to src/domain/editor/. Built before it, read history/ for editor/.

## Close audit

- web/screen-editor/controller.js (285 lines): near the 300-line limit; deliberate, the next screen-editor change splits it first.
- web/styles.css (374 lines, was 358) and src/domain/flow/index.js (301): over the limit; fix before release, already in EPIC-003 T-003.1.
- Screens and Play canvas 2 px horizontal scrollbar, from EPIC-002's sizer: fix before release, EPIC-001 T-001.1.
- Boundaries and tokens tests pass; no other finding.

## For the standard

- ProjectStandards.md, Design doc: a Design.md line a test parses changes in the same commit as the code it describes.
