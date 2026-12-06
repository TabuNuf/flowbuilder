# EPIC-009: Session fixes for Flow, Screens and Play

In short: Flow reads like a screen map (screen-shaped nodes, notes, labels, anchors, colours, animated direction, a screens-only view), Screens edits several elements and their colours at once, and Play's inputs respond.
Why it exists: Tabu's narrated session of the built app, 2026-12-06, turned up 27 points; Tabu ruled on the open ones the same day. Points 8, 17 and 22 are by design and 26 is a typo in Tabu's file, so they are left out.

Status: Planned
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
   - Decided: wrap between words; only a word wider than the node breaks inside.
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

## Test plan

## Notes

Decisions and deviations, newest first.

- 2026-12-06: Tabu's rulings: EPIC-008 first; screen name in the middle; Start left of the triangle; vertical icon toolbar; condition exits true/false, renamable; 8 anchors; Hide actions arrows labelled with the action; animated flow on every one-way link, per link and with a toolbar switch; colours on everything, positive green, negative red; notes link with dotted lines; all Play inputs, per visit; duplicate copies links among the selection; PLayer is Tabu's typo, no case rule; condition list only with nothing selected.

## Close audit

## For the standard
