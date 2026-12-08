# EPIC-011: Layers panel, percent layout and colour opacity

In short: Screens lays out with percent shares that fill their container and split by dragging, colours take an opacity, and Layers is its own box that folds and docks left or right.
Why it exists: Tabu's narrated session of the built app, 2026-12-07, laying out the Hangar Menu with visual elements; today sizes mix px and %, a new visual element is a 320 × 200 px box, colours are opaque, and the layer tree sits unfolded inside the screen list's box.

Status: Done
Closed: 2026-12-08
Design: Design.md, sections Screens, Flow (Colours), Files (Settings)
Order: after EPIC-010
Source: recording `~/Documents/ScreenCaptures/Bandicam_20261207_071346.mp4` with its transcript `~/Downloads/Bandicam_20261207_071346_1796624251205_1796624251315.txt`; frames in `~/Documents/ScreenCaptures/Bandicam_20261207_071346_frames/`

## Findings

1. `[design]` **Layer rows fold open and closed** `Decided`
   - Seen: nested visual elements list every child with no way to fold them, while palette groups fold (00:00:36).
   - Decided: a row with children has a fold arrow; all start open, the state lasts for the session, and selecting an element inside a folded row opens its ancestors.
2. `[design]` **Layers is a box of its own** `Decided`
   - Seen: the Layers heading sits in the same box as the screen list and the palette, so where screens end and layers begin is unclear (00:00:44 to 00:00:54).
   - Decided: the left column holds three boxes: screen list, Layers, palette.
3. `[design]` **The Layers box docks left or right** `Decided`
   - Seen: Tabu wants to move Layers elsewhere; the right column stands mostly empty under the screen's properties (00:00:58, frame 00-01-02).
   - Decided: dragging the box by its heading docks it in the left column (default) or the right column below the properties panel; the place is kept in the app's settings file.
4. `[design]` **A px or % unit per element** `Decided`
   - Seen: the visual element holds width 20 % beside height 1080 px, and the corner handle wrote 1536 px into the other one (frames 00-00-30, 00-03-10).
   - Cause: the corner handles always write px.
   - Decided: a Unit setting (px or %) in the Size group; switching converts width and height from the measured box; handles and new sizes write in it; a new relative visual element is in %. Saved on the element as Flow Builder's own field, outside the UI Toolkit style.
5. `[design]` **Percent children share their container** `Decided`
   - Seen: Tabu wants two visual elements dropped into a row screen to fill it, 100 % alone and 50 % each when there are two (00:01:42, 00:02:27 to 00:03:08).
   - Decided: a new % child splits the container's main axis equally with its % siblings and fills the cross axis; delete or move-out stretches the rest in proportion; a direction change swaps width and height of the % children. One undo step with the change that caused it.
6. `[design]` **A split handle between percent siblings** `Decided`
   - Seen: Tabu wants to drag where two % elements meet to change their widths (00:02:15, 00:02:49).
   - Decided: on the shared edge of two relative % siblings, a handle 6 screen px either side; the drag keeps their sum, each at least 5 %, snaps to whole percent, shows both values beside the edge; one undo step.
7. `[design]` **Every colour takes an opacity** `Decided`
   - Seen: a fill covers what is under it completely; Tabu wants colours a little transparent to see where elements are (00:01:52 to 00:02:13).
   - Decided: an opacity field, 0 to 100 %, beside every colour picker in Screens and Flow; stored as `#rrggbbaa`, `#rrggbb` while opaque.

## Tasks

- [x] T-011.1 Split ScreenSet before it grows (done when: src/domain/screens/index.js is under 230 lines with no behaviour change; npm test passes)
- [x] T-011.2 Colours keep an opacity in the model and the wireframe (done when: tests show #rrggbbaa accepted, lower-cased, ff alpha stored as #rrggbb, refused when malformed, round-tripped, and drawn with its alpha in Screens and Flow; npm test passes)
- [x] T-011.3 Colour rows get an opacity field (done when: tests show colourField splitting #rrggbbaa into picker hex and opacity percent, and a picked hex with an opacity combined into one value; npm test passes)
- [x] T-011.4 A px or % unit on each element (done when: domain tests show the unit saved, kept by copy, paste, duplicate and type defaults, cleaned on load, a switch converting width and height from a given box in one step, and a new relative visual element in %; npm test passes)
- [x] T-011.5 Unit setting in the panel; corner handles write in it (done when: tests show the panel model with a Unit field and a corner resize of a % element writing percentages of its parent's content box; npm test passes)
- [x] T-011.6 Percent children share their container (done when: domain tests show one % child at 100 %, a second making both 50 %, a third 33.33/33.33/33.34, a delete stretching the rest in proportion, a direction change swapping width and height, px siblings untouched, each as one undo step; npm test passes)
- [x] T-011.7 Split handle between percent siblings (done when: tests show a hit on the shared edge of two % siblings, a drag changing both while their sum stays, the 5 % floor, whole-percent snap, and one undo step; npm test passes)
- [x] T-011.8 Layer rows fold open and closed (done when: tests show layerRows hiding the children of a folded row, a fold arrow only on rows with children, and selecting a hidden element unfolding its ancestors; npm test passes)
- [x] T-011.9 Layers in a box of its own (done when: the Screens left column shows the screen list, Layers and the palette as three separate boxes with the panel border; a test of the mount shows three se-box hosts; npm test passes)
- [x] T-011.10 Layers box docks left or right (done when: tests show cleanSettings keeping layersDock left or right and defaulting to left, and the dock rule picking a side from a drop point; the box moves on drag in the page; npm test passes)
- [x] T-011.11 Check in play (done when: every check is confirmed, or its failure is a task in this epic)

Added with `doit add`, never by hand (`01-Tasks.md`, The board): a short title, the spec in the description, a Claude task's agent, model and effort in its fields (Tasks, A task for Claude). The last one is "Check in play" for Tabu; the last build task blocks it.

## Test plan

- Batch A: T-011.1 to .3 (src/domain/screens, src/domain/flow, web/wireframe, web/flow-editor, web/colour-field): development
- Batch B: T-011.4 to .7 (src/domain/screens, src/domain/editor, web/screen-editor): development
- Batch C: T-011.8 to .10 (web/screen-editor, src/store, src/server, web/settings): development
- Performance: none
- Check in play: T-011.11
- Close run 2026-12-07: Development 449 of 449; npm run test:audit ran no tests (the project has none yet).

## Notes

Decisions and deviations, newest first.

- 2026-12-07: the planner's calls where the recording left it open, for Tabu to overrule at Check in play: the dock places (left between screens and palette, right below properties), equal split on add with a proportional stretch on delete, the direction swap, 5 % minimum and whole-percent snap, % only by default for new relative visual elements.
- 2026-12-07: built after EPIC-010, whose T-010.2 leaves one #rrggbb check (cleanColour) for T-011.2 to widen.

## Close audit

- web/screen-editor/controller.js, 277 lines, not among Known hubs (03-Design.md, class size). Fix before release: EPIC-012, T-012.1.
- Nothing else found: the new files (screens/elements.js, screens/shares.js, screen-editor/split.js, columns.js) import only within their module or from the screens entry; layersDock reaches Screens from web/main.js, not by a sibling import; the class diagram names the new classes.

## For the standard

nothing
