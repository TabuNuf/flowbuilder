# EPIC-007: Editors that work like a diagram tool

In short: Flow and Screens handle like standard diagram and layout tools, so a large menu flow can be laid out, linked and repeated without busywork.
Why it exists: Tabu's own session in Flow Builder on the Rabbit Rocket Racing menus, 2026-12-06, found a stuck relative element, no way to link a button from Screens, no copy or defaults for elements, and a flow canvas that cannot be organised as in draw.io or yEd.

Status: Done
Closed: 2026-12-06
Design: Design.md, sections Flow and Screens
Order: after EPIC-003
Source: own session 2026-12-06, ~/Documents/ScreenCaptures/Bandicam_20261206_161053.mp4, transcript Bandicam_20261206_161053_1796570115937_1796570116055.txt, frames in Bandicam_20261206_161053_frames/
Related: EPIC-005 Flex layout for screens, EPIC-004 Flow and screens polish

## Findings

Numbers in brackets are the triage points of the session.

1. `[bug]` **A relative element stays where it was dragged** `Decided`
   - Seen: `< Back` switched back to relative kept its place at about 240, 186 instead of returning to its place in the column (01:22, frame 00-02-20). (#3)
   - Cause: switching to relative leaves left and top stored, the renderer still applies them, and the panel hides the offset fields for a relative element.
   - Decided: setting relative clears the four offsets in the same undo step; a file holding offsets on a relative element drops them on open.
2. `[design]` **Copy, paste and duplicate elements** `Decided`
   - Seen: every similar button is built from scratch (00:17). (#1)
   - Decided: Cmd-C, Cmd-V, Cmd-D and the element menu, as in Design.md, Screens, Copy, paste, duplicate.
3. `[design]` **A right-click menu on elements** `Decided`
   - Seen: Tabu right-clicked an element expecting copy and paste (00:17, 00:40). (#1, #2)
   - Decided: the menu in Design.md, Screens, Element menu, on the canvas and in the layer tree.
4. `[design]` **Defaults per element type** `Decided`
   - Seen: margin and padding are set on each button one by one (00:58). (#2)
   - Decided: "Use as default for <type>" stores the layout settings as the flow's default for that type, as in Design.md, Screens, Defaults per type.
5. `[design]` **Link a button to a screen from Screens** `Decided`
   - Seen: `< Back` cannot be made to lead to a screen (01:08); a new button cannot be added to the flow from Screens (02:03). (#4, #5)
   - Decided: a "Leads to" list in the properties panel that creates, moves or removes the action, as in Design.md, Screens, Leads to.
6. `[design]` **Delete a linked element in Screens** `Decided`
   - Seen: Delete is greyed on a linked button, with a note to delete the action in Flow (01:48, frame 00-01-50). (#6)
   - Decided: deleting a generated element deletes its action too, in one undo step, and the panel says so. Replaces the refusal of EPIC-005.
7. `[design]` **Zoom and pan in Screens** `Decided`
   - Seen: no way to zoom the screen canvas (02:23, frame 00-02-20). (#8)
   - Decided: as in Design.md, Screens, Zoom and pan, with the same gestures as Flow (finding 13).
8. `[design]` **Dotted paper on the screen** `Decided`
   - Seen: the screen in Screens is plain while Flow is dotted (02:51, frame 00-02-52). (#7)
   - Decided: a dot every 16 screen px at 100 %, scaling with the zoom, Screens only.
9. `[design]` **Thinner flow strokes** `Decided`
   - Seen: node and link lines read too thick (02:55, frame 00-02-57). (#9)
   - Decided: node and link strokes 2.25 to 1.5, bold link 3.5 to 2.5, a selected link 4 to 3 (bold 5 to 3.5), area 1.75 to 1.25. Wireframe strokes stay.
10. `[design]` **Another font on the flow canvas** `Proposed`
    - Seen: the handwriting on flow nodes does not read well (03:03). (#10)
    - Proposed: Tabu picks the font in T-007.1; the build task applies it to flow canvas labels only. Wireframes keep Patrick Hand unless the pick says otherwise.
11. `[design]` **Resize actions and conditions** `Decided`
    - Seen: "Select Lev…" is cut in its circle and circles cannot be resized (03:11, frame 00-03-12). (#11)
    - Decided: every node has the corner handle, with the minimums and label wrapping in Design.md, Flow, Resizing nodes.
12. `[design]` **Several nodes at once** `Decided`
    - Seen: the flow cannot be organised as in draw.io or yEd (03:18 to 03:33). (#12)
    - Decided: Shift-click, the selection box, Cmd-A, moving and deleting the selection, as in Design.md, Flow, Several at once.
13. `[design]` **Scroll pans, pinch zooms** `Decided`
    - Seen: as 12; an empty-canvas drag pans, so it cannot draw a selection box. (#12)
    - Decided: the gestures in Design.md, Flow, Pan and zoom. Replaces drag-to-pan and wheel-to-zoom.
14. `[design]` **Snap to the dot grid** `Decided`
    - Seen: as 12. (#12)
    - Decided: a dragged node or area snaps its top-left corner to the dot grid; Alt places it freely.
15. `[design]` **Bend points on links** `Decided`
    - Seen: arrows cannot be dragged around (03:24). (#12)
    - Decided: as in Design.md, Flow, Bends; saved with the link as an optional `points` list.
16. `[design]` **Reconnect a link's ends** `Decided`
    - Seen: as 15. (#12)
    - Decided: as in Design.md, Flow, Reconnecting, under the link rules.
17. `[bug]` **A handle drag back onto its own node shows a notice** `Decided`
    - Seen: "A node cannot link to itself" while arranging nodes (frame 00-03-12). (#13)
    - Decided: the drag does nothing and shows no notice.
18. `[design]` **A floating toolbar** `Decided`
    - Seen: the add buttons sit in a fixed bar above the canvas (03:40). (#14)
    - Decided: the toolbar floats over the canvas and moves by its grip, as in Design.md, Flow, Toolbar.
19. `[design]` **Hotkeys in Flow** `Decided`
    - Seen: every tool needs a click on the toolbar (03:48). (#15)
    - Decided: the keys in Design.md, Flow, Hotkeys, shown in each button's tooltip.

## Tasks

- [x] T-007.1 Pick the font for flow canvas labels (done when: the chosen font, and whether wireframes change too, is a comment on this task)
- [x] T-007.2 Setting an element to relative clears its offsets (done when: a test sets an absolute element with left and top to relative and finds no offsets stored or drawn; npm test passes)
- [x] T-007.3 Copy, paste and duplicate elements in Screens (done when: tests cover copying a subtree, pasting after the selection and into another screen, duplicating, and a generated element pasted as plain; npm test passes)
- [x] T-007.4 Right-click menu on elements in Screens (done when: a DOM-free menu model test lists the items per selection; npm test passes)
- [x] T-007.5 Defaults per element type, set from the element menu (done when: tests show a new element and a generated button start with the stored default, placed ones stay, reset clears, and defaults round-trip through the file; npm test passes)
- [x] T-007.6 Leads to: link a clickable element to a screen from Screens (done when: tests show picking a screen on a plain button adds one action and no second button, picking another moves the link, none removes the action, all one undo step each; npm test passes)
- [x] T-007.7 Deleting a generated element in Screens deletes its action (done when: tests show deleting a generated element, or a parent of one, removes the actions too and one undo brings all back; npm test passes)
- [x] T-007.8 Zoom and pan the Screens canvas (done when: viewport tests cover zoom limits, zoom around a point and fit; hits stay right after a zoom in a controller test; npm test passes)
- [x] T-007.9 Dotted paper on the screen in Screens (done when: the screen shows dots in Screens and none in Play, seen in the browser at 100 % and zoomed; npm test passes)
- [x] T-007.10 Thinner strokes on the flow canvas (done when: web/styles.css holds the new widths; npm test passes)
- [x] T-007.11 Apply the picked font to flow canvas labels (done when: flow labels draw in the font named on T-007.1, bundled and offline; npm test passes)
- [x] T-007.12 Resize actions and conditions, with wrapping labels (done when: domain tests cover the minimums and that an action stays round; a label wrap test passes; npm test passes)
- [x] T-007.13 Multi-select, selection box, and scroll-to-pan in Flow (done when: controller tests cover Shift-click, the box, Cmd-A, moving and deleting the selection as one undo step each, and wheel pan versus Cmd-wheel zoom; npm test passes)
- [x] T-007.14 Grid snap for nodes, and no notice on a self-drop (done when: tests show a dragged node lands on the grid, Alt leaves it free, and a handle drag onto its own node gives no notice; npm test passes)
- [x] T-007.15 Bend points on flow links (done when: domain tests round-trip link points; controller tests add, move and remove a bend as one undo step each; npm test passes)
- [x] T-007.16 Reconnect a link end by dragging it to another node (done when: tests show an end moved to an allowed node, a refused move keeping the link and giving the reason, and a drop on empty canvas changing nothing; npm test passes)
- [x] T-007.17 Floating toolbar on the flow canvas (done when: the toolbar floats at the canvas top left, moves by its grip and stays inside the canvas, seen in the browser; npm test passes)
- [x] T-007.18 Hotkeys for the flow tools (done when: a key map test covers S, A, C, R, F, Delete, Backspace and Escape and that each is ignored while typing; npm test passes)
- [x] T-007.19 Check in play (done when: every check is confirmed, or its failure is a task in this epic)

Added with `doit add`, never by hand (`01-Tasks.md`, The board): a short title, the spec in the description, a Claude task's agent, model and effort in its fields (Tasks, A task for Claude). The last one is "Check in play" for Tabu; the last build task blocks it.

## Test plan

- T-007.1 (Tabu picks the flow font): no tests; answered before T-007.11 starts
- Batch A: T-007.2 to .4 (src/domain/screens, src/domain/history, web/wireframe, web/screen-editor): development
- Batch B: T-007.5 to .7 (src/domain/screens, src/domain/flow, src/domain/history, web/screen-editor): development
- Batch C: T-007.8 to .10 (web/screen-editor, web/flow-editor styles): development
- Batch D: T-007.11 to .13 (web/flow-editor, src/domain/flow, web fonts): development
- Batch E: T-007.14 to .18 (web/flow-editor, src/domain/flow, src/domain/history): development
- Performance: none
- Check in play: T-007.19

## Notes

Decisions and deviations, newest first.

- 2026-12-06: the concrete numbers and gestures (stroke widths, minimum node sizes, 25 % to 400 % zoom, the hotkey letters, the 16 px dots, the menu items) are the planner's, from Tabu's session; Tabu may change any of them before the build starts.
- 2026-12-06: ordered after EPIC-003, whose size guard and controller splits touch the same editor files.

## Close audit

- Tests: Development 369 pass, 0 fail. Audit category: no tests yet (0 run).
- Guards: test/size.test.js and test/boundaries.test.js pass. Page writes go only through Editor commands; state and change events carry copies; no sibling page imports; no exported mutable state.
- Fix now, fixed: the class diagram lacked SelectionSet, LinkGestures and Removals; the Editor row lacked pasteElements and duplicateElements; the screen editor row lacked isZoomWheel.
- Fix before release, in EPIC-008: four hubs at the limit (screen-editor controller 300, flow domain index 300, flow-editor controller 299, screens domain index 283); viewport helpers written twice in Flow and Screens; the node minimums copied into web/flow-editor/geometry.js.
- Deliberate, answered by EPIC-008: Screens kept its own viewport copy because siblings cannot import each other; recommended a shared lower page module instead of a Departures row (T-008.2).
- Browser, during the build: the floating toolbar wrapped its labels at the canvas edge, fixed in T-007.17. Dots in Screens are invisible at fit zoom on a 1920x1080 screen (24 %), noted on T-007.9.

## For the standard

- A lower shared module for code two sibling modules need, instead of a copy in each, applies to any stack with the sibling rule. Named to Tabu.
