# EPIC-006: Visual element and screen properties

In short: The plain container becomes UI Toolkit's visual element with a background colour, and the screen gets its own properties apart from the selected element's.
Why it exists: Tabu asked for both on 2026-12-06, after EPIC-005. The group is renamed rather than kept beside a new visual element, because the two would be the same thing. Until now the canvas size showed above every selected element's properties.

Status: Done
Closed: 2026-12-06
Design: Design.md, section Screens (Layout settings, Screen properties, Components)
Order: after EPIC-005
Source: Tabu's request in chat, 2026-12-06
Related: EPIC-005 Flex layout for screens (it built the group and the layout panel)

## Findings

1. `[design]` **Visual element replaces group** `Decided`
   - Seen: the group added in EPIC-005 is a bare UI Toolkit `VisualElement` under another name.
   - Decided: the type is `visualElement`, named "Visual element" in the palette. Patterns and the old-file reflow use it. A saved `group` loads as a `visualElement`.
2. `[design]` **Background colour on a visual element** `Decided`
   - Decided: a style key `backgroundColor` (UI Toolkit's name), a `#rrggbb` value or unset. The properties panel shows a colour picker and a None button for a visual element. The colour is drawn inline and is the same in light and dark.
3. `[design]` **The screen has its own properties** `Decided`
   - Seen: the canvas size showed at the top of the panel above every selected element's properties.
   - Decided: with an element selected, the panel shows only that element. The screen's properties (canvas size, the root's container settings and padding) show when the screen is selected (a click on empty canvas, or the Screen row in the layer tree) or nothing is.

## Tasks

- [x] T-006.1 Group becomes visual element, with a background colour style (done when: Domain and render tests find visualElement in the catalogue, patterns and reflow, a saved group loaded as visualElement, backgroundColor set, refused and cleared, and drawn inline; npm test passes)
- [x] T-006.2 Screen properties apart from the selected element, and the colour field (done when: Panel tests show only element properties with an element selected, the screen properties (canvas size, root layout) with the screen or nothing selected, and a colour picker with None for a visual element, each change one undo step; npm test passes)
- [x] T-006.3 Check in play (done when: Every check is confirmed, or its failure is a task in this epic)

Added with `doit add`, never by hand (`01-Tasks.md`, The board). The last one is "Check in play" for Tabu; the last build task blocks it.

## Test plan

- Batch A: T-006.1 and .2 (domain screens, wireframe, screen editor panels): development. Two tasks, because the epic has only two.
- Performance: none
- Check in play: T-006.3

## Notes

Decisions and deviations, newest first.

- 2026-12-06: build done, development 318 of 318. Close walk under npm start: a visual element added from the palette, coloured with the picker and cleared with None, the panel showing only the element when it is selected, and Screen with the canvas size after a click on empty canvas, with the Screen row marked. No console errors. Deviation: the Colour field sits after the layout section; the root refuses backgroundColor.

- 2026-12-06: the Design.md palette list names "visual element" before the code does, so the Design.md change is committed with T-006.1 (ProjectStandards.md, Design doc).
- 2026-12-06: started while EPIC-005 waits only on its Check in play task, so it needed no yes (Core/04-Epics.md, Check in play).

## Close audit

- Nothing new. web/screen-editor/controller.js is unchanged at 285 lines; web/styles.css stays over the limit, queued in EPIC-003 T-003.1.

## For the standard

- nothing
