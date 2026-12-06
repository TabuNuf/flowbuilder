# EPIC-004: Flow and screens polish

In short: The flow canvas and the screen palette become easier to read and edit: renaming, resizing, link settings, adding from a link, areas, a nicer canvas, and a File menu that shows.
Why it exists: Tabu's narrated session of the built app, 2026-12-06 (17 points, ruled "all fix", 9 and 15 merged); it adds to what EPIC-002 built.

Status: Done
Closed: 2026-12-06
Design: Design.md, sections Flow, Screens and Files
Order: after EPIC-002
Source: Bandicam_20261206_104058.mp4 and its transcript; frames in ~/Documents/ScreenCaptures/Bandicam_20261206_104058_frames/
Related: EPIC-003 Conformance (same files: web/flow-editor/controller.js, web/styles.css)

## Findings

1. `[bug]` **File menu opens behind the window** `Decided`
   - Seen: clicking File showed nothing (00:00:01).
   - Cause: likely stacking: `.file-menu ul` sits in the top bar, which has no z-index, under the positioned `.mode-container` that follows it. Not confirmed.
   - Decided: the File menu opens in front of every view and panel.
2. `[design]` **Toolbar buttons show the node's shape** `Decided`
   - Seen: "+ Screen", "+ Action", "+ Condition" are text only (00:00:07).
   - Decided: each button shows its node's shape (square, circle, diamond) beside the name.
3. `[design]` **Rename actions on the canvas and in the panel** `Decided`
   - Seen: a double-click on an action did not rename it in the built app, and the panel has no name field (00:00:28).
   - Cause: `doubleClick` → `startRename` exists in the code; why it did not work in the app is not known.
   - Decided: double-click renames in place, and the properties panel has a Name field for any selected node.
4. `[design]` **Rename screens the same way** `Decided`
   - Seen: same as 3, for screens (00:00:47).
   - Decided: as 3.
5. `[design]` **Resize screen nodes** `Decided`
   - Seen: screen nodes move but have a fixed size (00:00:55).
   - Decided: a bottom-right corner handle on a selected screen node, at least 120 × 48, saved with the flow.
6. `[design]` **Dotted-paper background** `Decided`
   - Seen: the canvas is plain white (00:01:02).
   - Decided: a dotted-paper background that pans and zooms with the flow.
7. `[design]` **A nicer canvas** `Decided`
   - Seen: the canvas looks plain (00:01:06).
   - Decided (changed 2026-12-06, look direction 3): marker on paper, light and dark, flat strokes with no shadows, a darker stroke on hover, the selected one in the accent, labels in the bundled Patrick Hand font; tokens only (Design.md, Look).
8. `[design]` **Add a node by dropping a link on empty canvas** `Decided`
   - Seen: a connected node takes two steps, add then link (00:01:15).
   - Decided: a link dropped on empty canvas opens a popup with the node types the link rules allow; the pick is created, named and linked in one undo step.
9. `[design]` **Link settings: direction, flip, line style** `Decided`
   - Seen: a selected link shows no settings, and every link looks the same (00:01:31, 00:03:10).
   - Decided: the properties panel shows direction (one way, both ways), Flip (refused with the rule's reason), line (solid, dashed, dotted) and weight (normal, bold). Both ways is a drawing only; Play follows start to end.
10. `[design]` **Rename the flow by clicking its name** `Decided`
    - Seen: the flow's name in the top bar was clicked and selected as text (00:02:11).
    - Decided: a click renames in place; a saved flow is written under the new name and the old file removed in one step.
11. `[design]` **Pictures in the palette** `Decided`
    - Seen: the palette in Screens is text only (00:02:37).
    - Decided: each component and pattern shows a small picture drawn by the wireframe renderer.
12. `[design]` **Folding palette groups** `Decided`
    - Seen: the palette is one long list (00:02:47).
    - Decided: each group folds by clicking its heading; all start open; the state lasts the session.
13. `[design]` **Dashed outline on the selection** `Decided`
    - Seen: a selected node shows only a thicker border (00:03:03).
    - Decided: a selected node or area shows a dashed outline a few pixels outside its shape.
14. `[design]` **Areas that group nodes** `Decided`
    - Seen: a large flow cannot be split into areas (00:03:22).
    - Decided: "+ Area" then a drag draws a named, tinted rectangle behind the nodes; its title bar moves it with every node whose centre is inside; its corner resizes it; deleting it leaves the nodes; saved with the flow.
15. `[design]` **Wireframes and chrome in the same paper look** `Decided`
    - Seen: Tabu picked look direction 3 (marker on paper) from ten mockups, 2026-12-06; the wireframes and the chrome are still flat greys.
    - Decided: wireframe components in Screens and Play are drawn in marker on paper with handwritten text; the top bar, panels and dialogs take the paper tones; menus, panels and lists keep the system font (Design.md, Look).

## Tasks

- [x] T-004.1 File menu opens in front of every view and panel (done when: A page test or a check in the browser under npm start shows the File menu's list above the flow canvas and the panel dock; npm test passes)
- [x] T-004.2 Rename the flow by clicking its name in the top bar (done when: A store test renames a flow file and refuses a used or bad name; a controller test renames a saved and an unsaved flow; npm test passes)
- [x] T-004.3 Palette shows a small picture of each component and pattern (done when: A palette test finds a picture for every catalogue component and pattern; npm test passes)
- [x] T-004.4 Palette groups fold open and closed from their heading (done when: A palette test folds and unfolds a group and keeps the state across a remount in the session; npm test passes)
- [x] T-004.5 Flow data: screen size, link direction and style, flip, add a linked node (done when: Domain tests cover each new command, its refusals and undo, and an old flow file round-trips unchanged; npm test passes)
- [x] T-004.6 Flow data: areas (done when: Domain tests add, move (with the nodes inside), resize, rename and remove an area, with undo, and round-trip it; npm test passes)
- [x] T-004.7 Toolbar shape icons, dotted-paper background, dashed selection outline (done when: A render test finds the shape icon on each add button, the background pattern under the world transform and a dashed outline on the selected node; npm test passes)
- [x] T-004.8 Rename any node in place and from a Name field in the panel (done when: A controller test renames by double-click and by the Name field; the reason double-click failed in the built app is written in the task's comment; npm test passes)
- [x] T-004.9 Resize screen nodes from a corner handle (done when: A controller test drags the corner of a selected screen node and finds its new size, clamped to 120 × 48, in one undo step; npm test passes)
- [x] T-004.10 Link settings in the panel: direction, flip, line and weight (done when: A controller test changes each setting and flips a link (and gets the refusal reason); a render test finds both arrowheads and the dash pattern; npm test passes)
- [x] T-004.11 Drop a link on empty canvas to add a linked node (done when: A controller test drops a link on empty canvas, picks a type and finds the new node linked in one undo step; a drop from a node with no allowed type shows the reason; npm test passes)
- [x] T-004.12 Areas on the flow canvas: draw, move with their nodes, resize, rename, delete (done when: Controller tests draw an area, move it with the nodes inside, resize it, rename it and delete it, each one undo step; npm test passes)
- [x] T-004.13 Marker-on-paper look on the flow canvas, with the bundled handwriting font (done when: Under npm start the flow canvas shows flat marker strokes, a darker hover stroke and handwritten labels in light and dark; the font is served as font/ttf; tokens.test.js and npm test pass)
- [x] T-004.14 Check in play (done when: Every check is confirmed, or its failure is a task in this epic)
- [x] T-004.15 Screens: double-click picks one pattern piece in the built app (done when: A screen controller test picks one piece of a pattern with two presses on it, and dblclick is no longer wired in web/screen-editor; npm test passes)
- [x] T-004.16 Screen node resize keeps the top-left corner in place (done when: A controller test drags the corner handle and finds the node's top-left corner unchanged and its size changed, in one undo step; npm test passes)
- [x] T-004.17 Marker-on-paper look in the wireframes and the chrome (done when: Under npm start, Screens and Play show the components in marker on paper with handwritten text, and the top bar and panels in paper tones, in light and dark; tokens.test.js and npm test pass)

## Test plan

- Batch A: T-004.1 to .4 (files, server, store, screen-editor palette): development
- Batch B: T-004.5 to .7 (domain flow, history, flow-editor render): development
- Batch C: T-004.8 to .10 (flow-editor controller, properties, render): development
- Batch D: T-004.11, .12, .15, .16 (flow-editor, screen-editor controller, domain flow): development
- Batch E: T-004.13 (flow canvas look, font, server): development
- Batch E: T-004.17 (wireframe, styles, tokens): development
- Performance: none
- Check in play: T-004.14

## Notes

Decisions and deviations, newest first.

- 2026-12-06: build done, development 284 of 284; no Audit tests exist yet. T-004.16 added for the resize growing around the centre. The look was seen in Electron, light and dark, by the T-004.13/.17 agent.
- 2026-12-06: look direction 3, marker on paper, chosen from ten mockups. Finding 7 changes from soft shadows to paper; T-004.13 is rewritten for it and bundles the font; T-004.17 (finding 15) carries the look to the wireframes and the chrome.
- 2026-12-06: T-004.8 found why double-click failed in the built app: every press redraws the SVG, so Electron sends no click or dblclick on the replaced element. The flow controller now detects two presses itself. Screens wires dblclick the same way, so T-004.15 was added; T-004.12 uses the controller's detection. Rule for ProjectStandards.md at the close.

- 2026-12-06: the flow file gains optional fields (a screen's `w` and `h`, a link's `both`, `line` and `weight`, a top-level `areas` list). A file without them loads as before; T-004.5 and .6 hold that with a test.
- 2026-12-06: web/flow-editor/controller.js (254 lines) and web/styles.css (315) will grow here. A task that takes a file past 300 lines splits it in the same commit, so EPIC-003's splits start from what this epic leaves.
- 2026-12-06: planned from Tabu's narrated session; points 11 and 17 of the triage needed no work.

## Close audit

- web/styles.css (358 lines) and src/domain/flow/index.js (301): over the 300-line limit; fix before release, in EPIC-003 T-003.1 (comment added).
- web/tokens.css: grey tokens nobody reads since T-004.17; fix before release, EPIC-003 T-003.4.
- Boundaries and tokens tests pass; no other finding.

## For the standard

- ProjectStandards.md, Page input: no click or dblclick on an element a press redraws; the controller detects presses itself. Named to Tabu as a candidate for the App layer.
