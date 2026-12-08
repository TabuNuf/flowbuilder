# EPIC-009: Session fixes for Flow, Screens and Play

In short: Flow reads like a screen map (screen-shaped nodes, notes, labels, anchors, colours, animated direction, a screens-only view), Screens edits several elements and their colours at once, and Play's inputs respond.
Why it exists: Tabu's narrated session of the built app, 2026-12-06, turned up 27 points; Tabu ruled on the open ones the same day. Points 8, 17 and 22 are by design and 26 is a typo in Tabu's file, so they are left out.

Status: Done
Closed: 2026-12-08
Design: Design.md, sections Flow, Screens, Play
Order: after EPIC-008
Source: recording `~/Documents/ScreenCaptures/Bandicam_20261206_190847.mp4` with its transcript in `~/Downloads/`; triage numbers below are from the chat that analysed it

## Findings

1. `[design]` **Screens pans with Space and the middle button** `Decided`
   - Seen: in Screens a middle-button or Space drag does nothing; buttons sit cut off at the canvas edge (triage 1, 2; 00:00:00, 00:04:57, 00:10:18).
   - Decided: Space-drag and middle-drag pan the Screens canvas as in Flow.
2. `[design]` **Multi-select in Screens** `Decided`
   - Seen: only one element can be selected, so a shared setting is set one at a time (triage 4; 00:00:34, 00:09:34).
   - Decided: Shift-click on canvas or layer row toggles an element in the selection; the panel shows shared fields, blank where they differ, and a value set applies to all in one undo step; Delete, copy, duplicate and arrows act on all; a drag moves the pressed element only.
3. `[bug]` **Tab leaves the properties panel** `Decided`
   - Seen: Tab in a Screens properties field jumps out of the panel (triage 6; 00:09:28).
   - Decided: Tab and Shift-Tab move through the panel's fields in reading order, and focus stays in the panel after a value is applied.
4. `[design]` **Fill, line and text colour on elements** `Decided`
   - Seen: the positive and negative buttons look like the plain button; only a visual element has a colour (triage 3, 5, 7; 00:00:23, 00:08:55, 00:09:52).
   - Decided: every element has fill, line and text colour (`backgroundColor`, `borderColor`, `color`); positive starts green, negative red, from tokens in both themes; "Use as default for <type>" stores colours too.
5. `[bug]` **Play inputs do nothing** `Decided`
   - Seen: in Play a toggle, checkbox or dropdown ignores clicks (triage 24, 25; 00:10:25 to 00:10:35).
   - Decided: toggle, checkbox, radio group, dropdown, tabs, slider and text field respond; state lasts while Play is open and is never saved; a linked input changes state, then follows its action.
6. `[design]` **Screen nodes look like screens** `Decided`
   - Seen: a screen node is a plain rectangle like any box (triage 13; 00:02:54, 00:06:32 to 00:07:53).
   - Decided: outline, an empty header bar and footer bar, the name in the blank middle.
7. `[bug]` **Start label is cut off** `Decided`
   - Seen: "Start" sits above the start screen's corner, half hidden (triage 14; 00:03:04).
   - Decided: the triangle stays left of the node with "Start" left of it on the same line, fully visible.
8. `[bug]` **Labels break inside words** `Decided`
   - Seen: "Settings" wraps as "Settin / gs" in its circle (triage 23).
   - Cause: the label already wraps by word; "Settings" alone is wider than the circle's label box, so the rule for a too-wide word breaks it.
   - Decided: a word wider than the node shrinks the label's text, down to 12 px, before it is broken.
9. `[design]` **Condition list only with nothing selected** `Decided`
   - Seen: every selected node and link shows the flow's whole condition list with Remove (triage 27).
   - Decided: a selection shows only its own fields; the flow's condition list shows with nothing selected.
10. `[design]` **Vertical icon toolbar** `Decided`
    - Seen: the toolbar is a wide row of named buttons (triage 15; 00:06:13).
    - Decided: one vertical column of icon buttons under the grip, name and hotkey in each tooltip.
11. `[design]` **Notes on the canvas** `Decided`
    - Seen: there is nowhere to write an explanation (triage 21; 00:08:09).
    - Decided: a Note node (sticky note, multi-line text, hotkey N) that can link to any node with a dotted line; no link rules apply and Play ignores it.
12. `[design]` **Duplicate in Flow** `Decided`
    - Seen: Cmd-D does nothing in Flow (triage 12; 00:02:23).
    - Decided: Cmd-D copies the selected nodes, areas and the links among them one grid step down-right, with screen layouts, in one undo step (Design.md, Flow, Duplicate).
13. `[design]` **Labels on links** `Decided`
    - Seen: a condition's two exits cannot be told apart or named (triage 10, 11; 00:01:15 to 00:02:00).
    - Decided: a double press on a link edits its label, also a Label field in its settings; condition exits show "true" and "false" until renamed.
14. `[design]` **Anchor points on nodes** `Decided`
    - Seen: an arrow end cannot be put on a chosen side of a node (triage 9; 00:01:04).
    - Decided: eight anchors per node; a link end released within 16 screen px of one attaches and stays there; anchors are saved with the link.
15. `[design]` **Colours in Flow** `Decided`
    - Seen: flow objects are all one colour (triage 19; 00:04:44).
    - Decided: nodes and areas get fill and line colour, links line colour, saved with the flow.
16. `[design]` **Animated link direction** `Decided`
    - Seen: a solid line does not show which way it goes; Tabu asked for moving dashes (triage 18, 20; 00:04:29, 00:05:07).
    - Decided: one-way links show a moving dash pattern in their direction, solid ones a lighter dash over the line; a per-link Animate setting and a session toolbar switch Animate links.
17. `[design]` **Hide actions: the screens-only view** `Decided`
    - Seen: Tabu wants to see only how screens connect (triage 16; 00:02:42, 00:04:03).
    - Decided: a toolbar switch (hotkey H) hides actions and conditions and draws one arrow per action from its screen to each screen it reaches, labelled with the action's name.

## Tasks

- [x] T-009.1 Split ScreenController before it grows (done when: web/screen-editor/controller.js is under 240 lines with no behaviour change; npm test passes)
- [x] T-009.2 Space and middle-drag pan in Screens (done when: a controller test shows a Space-held or middle-button drag panning the Screens view; npm test passes)
- [x] T-009.3 Shift-click multi-select in Screens (done when: tests show Shift-click toggling, a style set on two elements as one undo step, and delete, duplicate and arrows acting on all; npm test passes)
- [x] T-009.4 Tab stays in the Screens properties panel (done when: Tab and Shift-Tab step through the panel fields in reading order after a value commits (a DOM-free test of the focus rule, or a page check noted for Check in play); npm test passes)
- [x] T-009.5 Fill, line and text colour on every element (done when: tests show borderColor and color in STYLE, drawn by the wireframe, kept by type defaults, and positive and negative buttons drawn from their tokens; npm test passes)
- [x] T-009.6 Inputs respond in Play (done when: tests show each input type changing its play state and a linked toggle changing then following its action; npm test passes)
- [x] T-009.7 A too-wide word shrinks the label before it breaks (done when: a label.js test shows "Settings" in a 64 px action drawn whole at a smaller size, and breaking only below 12 px; npm test passes)
- [x] T-009.8 Condition list shows only with nothing selected (done when: a test shows the Flow panel model without the condition list for a selected node or link and with it for an empty selection; npm test passes)
- [x] T-009.9 Start marker sits left of the start screen, fully visible (done when: a render test puts "Start" left of the triangle on the node's middle line, outside the node; npm test passes)
- [x] T-009.10 Split FlowGraph before it grows (done when: src/domain/flow/index.js is under 230 lines with no behaviour change; npm test passes)
- [x] T-009.11 Split the flow CanvasController before it grows (done when: web/flow-editor/controller.js is under 230 lines with no behaviour change; npm test passes)
- [x] T-009.12 Note nodes and note links in the flow domain (done when: domain tests show a note added, its multi-line text kept, a note link to any node type accepted, Play and the link rules ignoring note links, and the JSON round trip; npm test passes)
- [x] T-009.13 Link label, anchors, animate and colours in the model (done when: domain tests show each new field set, cleared, refused when bad, and round-tripped through JSON, with an old file loading unchanged; npm test passes)
- [x] T-009.14 Duplicate nodes, areas and their links as one command (done when: editor tests show a duplicated screen with its layout and action, an action copied alone getting a new button on the same screen, and one undo step restoring the flow; npm test passes)
- [x] T-009.15 Screen nodes drawn as screens (done when: a render test shows a screen node with outline, header bar and footer bar and its label inside the middle band; npm test passes)
- [x] T-009.16 Vertical icon toolbar with Hide actions and Animate switches (done when: tests show the toolbar's button order, tooltips with name and hotkey, the two switches' pressed state, and the N and H hotkeys; npm test passes)
- [x] T-009.17 Add, draw and edit notes on the flow canvas (done when: tests show N and the toolbar adding a note at the view centre, the Text field committing several lines, and a note link drawn dotted with no arrowhead; npm test passes)
- [x] T-009.18 Labels on links, edited by a double press (done when: tests show a double press on a link opening the label edit, the label committed as one undo step, the Label field in Link settings, and condition exits reading true and false until renamed; npm test passes)
- [x] T-009.19 Eight anchor points to attach link ends (done when: tests show the eight anchor positions per node type, an end released within 16 screen px attaching and following a moved or resized node, and a far release staying free; npm test passes)
- [x] T-009.20 Colour settings for flow nodes, areas and links (done when: tests show the panel model offering Fill and Line for a node or area and Line for a link, each change one command, and the drawing using the colours; npm test passes)
- [x] T-009.21 Animated direction on one-way links (done when: tests show an animated class on one-way links with Animate on and the switch on, none on both-ways, note or switched-off links, and the Animate checkbox as one command; npm test passes)
- [x] T-009.22 Cmd-D duplicates the Flow selection (done when: a controller test shows Cmd-D calling duplicateNodes with the selection and selecting the copies; npm test passes)
- [x] T-009.23 Hide actions shows the screens and their connections (done when: tests show screenArrows giving one arrow per action and reached screen through conditions, the snapshot hiding actions and conditions while on, and linking refused while on; npm test passes)
- [x] T-009.24 Check in play (done when: every check is confirmed, or its failure is a task in this epic)
- [x] T-009.25 Play detects clicks from pointer events; typing respects isTyping (done when: tests show a linked slider following its action after a drag, and Play's typing ignored while isTyping is true; npm test passes)
- [x] T-009.26 Class diagram matches the flow controller and PlaySession (done when: the class diagram lists CanvasController's duplicateSelection, toggleSwitch, switches, setColour and the current pointer signatures, and PlaySession's current methods; npm test passes)
- [x] T-009.27 The drop popup and context menu stay inside the canvas (done when: the popups are placed through clampPlace after they are measured; npm test passes)
- [x] T-009.28 New nodes land on free canvas, not on top of others (done when: a test shows freeSpot stepping past a node whose box the new node would overlap; npm test passes)

## Test plan

- Batch A: T-009.1 to .5 (web/screen-editor, src/domain/screens, src/domain/editor, web/wireframe, web/tokens.css): development
- Batch B: T-009.6 to .9 (web/play, web/wireframe, web/flow-editor label, render and panel): development
- Batch C: T-009.10 to .14 (src/domain/flow, src/domain/editor, web/flow-editor controller split): development
- Batch D: T-009.15 to .19 (web/flow-editor render, chrome, keys, node edits, links, geometry): development
- Batch E: T-009.20 to .23 (web/flow-editor, src/domain/flow/navigate.js): development
- Performance: none
- Check in play: T-009.24

## Notes

Decisions and deviations, newest first.

- 2026-12-06: T-009.25: the click detector and the typing guard live in a new DOM-free `web/play/press.js` (`PressTracker`, `playTyping`) so tests reach them. The editor refuses to link a slider (`CLICKABLE_TYPES`), so the slider test loads a file whose linked button is a slider; the catalogue is unchanged.
- 2026-12-06: T-009.23: the hide logic lives in a new `web/flow-editor/hide-actions.js` (`shownFlow`, `arrowLinks`) that the snapshot and the controller share, so hit tests, Select all, Fit and the context menu see only what is drawn; edge handles are not drawn while Hide actions is on, and a selected hidden node or link is deselected when it is switched on. An action not linked from a screen gives no arrow. Two actions between the same screens draw two arrows that may overlap.
- 2026-12-06: T-009.20: the Screens colour row (`colourField`, `rgbToHex`, token probe, input and None) moved to a new lowest page module `web/colour-field/` that both editors import, per the Shared page code rule; `props-model.js` re-exports `colourField` and `rgbToHex`, and `test/boundaries.test.js` lists the module as shared. Colours reach the SVG as CSS custom properties on the group (not inline fill/stroke) so hover and selection still override; hover on a coloured object mixes its colour with `--marker-strong`. Arrowheads are one `<marker>` per link colour added to the defs (not context-stroke).
- 2026-12-06: T-009.19: `addLink` and `reconnectLink` take an optional anchor (the "to" end, or the moved end) and set it in the same command, so the link and its anchor are one undo step; domain `FlowGraph` unchanged. A new link's "from" end stays free (the edge handle starts it). Dragging a reconnect end onto another anchor of the same node only sets or frees that anchor (`setLinkAnchor`). `linkCurve` and `polyline` take the link as an optional last argument; with anchors the bend aims between the two attached points.
- 2026-12-06: T-009.18: the label box opens with the text the link shows (so "true" for an unnamed condition exit); committing unchanged text records nothing. The second press of a double press opens the box on the release, as rename does. Label drawn on a 20 px patch of `--paper`, 13 px in `--flow-font`, centred on the line middle (no longer above it).
- 2026-12-06: T-009.17: the drop popup lists Note whenever a dry run on a copy of the flow (`FlowGraph.addLinkedNode`) allows it, so "no type allowed" now shows the rule's reason above the Note entry instead of alone. A note's text is drawn at 15 px (names are 17) with `wrapNote`; paragraphs wrap on their own at the smallest size any needs. New tokens `--yellow-100`, `--yellow-900` and the role `--flow-note`.
- 2026-12-06: T-009.16: the Note button needed a note size, so `geometry.js` got a default note half-size (160 x 96) and `dragSize` the note minimum in this task, not in T-009.17. The Animate button has no hotkey, so its tooltip is the bare name.
- 2026-12-06: T-009.15: the bands are paths with rounded outer corners over the outline (the outline stays the rect from `shape()`); the line under the header and over the footer is a 1 px `screen-rule`. Commits end with `Co-Authored-By: Claude Sonnet 5.5` (the session's attribution), not the brief's Opus 5.5 line.
- 2026-12-06: T-009.14: duplicateNodes returns `{ok, ids, areaIds}`. The copied layout is built from Screens' own put, pasteElements and setElementAction, so ScreenSet (at its 283-line hub limit) is unchanged. A copied area keeps its name. Links to nodes outside the copy, and an action's link to a screen not copied, are left out; carryLink (shared with swapExits) moved to duplicate.js.
- 2026-12-06: T-009.13: swapExits now keeps every field of the remade links (style, colour, bends, anchors as well as the label; style and bends were lost before). A flip swaps the two anchors so each stays on its node. commands.js passed 300 lines, so the screen commands moved to screen-commands.js and the shared labels and `each` to labels.js. The colour field on a link is `color`, on nodes and areas `fill` and `line`; the read "true"/"false" is the domain's `linkText`, which batch D's drawing can use.
- 2026-12-06: T-009.12: a note link ignores the exit passed in, rather than refusing it, so a drag from a condition onto a note works with the exit nextExit gives. allowedTargets never lists note (it follows no rule; the drop popup has no note entry until batch D adds one). Setting both ways on a note link is refused.
- 2026-12-06: T-009.11: a pointer move after the press that opens a rename used to throw (that drag has no start point); NodeGestures now ignores it. Swap exits moved into NodeEdits with the drags' split.
- 2026-12-06: batch B: T-009.7 and .9 committed before .6 and .8 (shared render.js). wrapLabel returns {lines, size}. Play takes isModified from the root so typing ignores shortcuts. A linked slider's drag does not follow its action.

- 2026-12-06: T-009.5: the negative button drops its dashed, transparent look for the red tokens; the positive keeps its 3 px line. A line colour also colours the component's own strokes (knob, box, chevron, track) through `--wf-line`; the visual element's dashed outline is unchanged. backgroundColor's display name is now Fill (saved name unchanged). With several selected, a colour that differs shows as none.
- 2026-12-06: T-009.4: the cause was the Screens panel rebuilding on every commit, dropping the focused field. The Flow properties panel keeps its Name field across renders, so it does not share the cause and was left alone. Tab wraps from the last panel field to the first rather than leaving the panel.
- 2026-12-06: T-009.3: the arrows on several elements are one new Editor command, `arrowElements`, beside `setElementsStyle`; with several selected the panel shows the shared layout fields and Delete only (no label, type or Leads to), and a corner handle resizes the element it belongs to alone.
- 2026-12-06: Tabu's rulings: EPIC-008 first; screen name in the middle; Start left of the triangle; vertical icon toolbar; condition exits true/false, renamable; 8 anchors; Hide actions arrows labelled with the action; animated flow on every one-way link, per link and with a toolbar switch; colours on everything, positive green, negative red; notes link with dotted lines; all Play inputs, per visit; duplicate copies links among the selection; PLayer is Tabu's typo, no case rule; condition list only with nothing selected.

## Close audit

Diff e5b16bf^..24aba27 read against Architecture.md, 03-Design.md, App/README.md, Deviations.md and ProjectStandards.md, 2026-12-06. Development 432 of 432; no Audit tests exist yet. Page walked in the browser (npm start): add, link, drop popup, note, Hide actions, animation running, Screens multi-select, Play toggle and navigation, Cmd-Z; no console errors.

- web/play/index.js: a linked slider lost its click because the press redraws the canvas (Page input rule). Fix now: T-009.25.
- Docs/Architecture.md class diagram: CanvasController and PlaySession disagreed with the code. Fix now: T-009.26.
- web/play/index.js: Play's typing ignored isTyping. Fixed in T-009.25.
- web/play/session.js: inputs was a public field. Deliberate at first; made private in T-009.25 instead of asking.
- web/colour-field/ and web/flow-editor/colour-panel.js styled by screen-editor.css. Fix before release: EPIC-010 T-010.1.
- The #rrggbb check in both src/domain/flow/colours.js and src/domain/screens/layout.js. Fix before release: EPIC-010 T-010.2.
- Seen in the page walk, not this epic's code: the drop popup is not clamped to the canvas and clips at its right edge; nodes added by hotkey land on top of each other. Named to Tabu.

## For the standard

- ProjectStandards.md, Page input: the rule now names Play, whose canvas redraws on a press too (EPIC-009 slider). Project-specific; nothing for ClaudeStandards.
