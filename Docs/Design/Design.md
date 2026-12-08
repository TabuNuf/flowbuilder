# Flow Builder: Design

In short: A desktop tool where a user flow (actions, screens, conditions) generates low-fidelity wireframe screens that can be edited and clicked through, switching freely between the flow and the screens.

2026-12-08 · Tabu

What the app is now. The source of truth for what gets built. When code and this document disagree, one of them changes in the same commit and the Changelog says which.

## Purpose

Tabu designs UI menus for games and apps. Today the flow and the wireframes are drawn separately, so every change is made twice. Here the flow is the starting point and creates every screen it needs; the screens are then edited by hand and clicked through along the flow.

Left out for now: the export Claude converts into a UI Toolkit setup (a later epic; the saved file is kept clean enough for it), high-fidelity styling, sharing and collaboration.

## Users and their jobs

**Tabu, designing a menu.** Builds a flow, opens its screens, arranges and adds components, clicks through the result, and goes back to the flow to change it. Done means the flow and the clickable wireframes agree and show how the menu works.

**Claude, later.** Reads a saved flow file and implements it as UI Toolkit with the project's own components. Needs a file that names every screen, component, action, condition and link plainly.

## Starting the app

Flow Builder is an Electron desktop app. Double-clicking it opens one window; closing the window or quitting the app ends everything. No terminal, no browser.

Inside, the app starts its local server on 127.0.0.1 on a free port and loads the page from it. The same server also runs alone with `npm start`, for tests and for checking the page in a browser.

## Platforms

- **macOS:** `Flow Builder.app`, built from the repo.
- **Windows 10 and 11:** an installer, built from the repo. Unsigned for now, so Windows SmartScreen warns on first install.
- Shortcuts use Cmd on macOS and Ctrl on Windows. Where this document writes Cmd, Windows uses Ctrl.
- A change to the code reaches the app only when it is rebuilt (`npm run dist:mac`, `npm run dist:win`).

## Modes

Three views of the same flow, switched from a bar at the top. Switching keeps the selection: a screen selected in the flow opens in the screen editor and in play, and the screen shown in play is highlighted in the flow.

- **Flow:** the diagram.
- **Screens:** the wireframe editor.
- **Play:** the click-through prototype.

## Look

Marker on paper: the app looks like a sketch, so nobody mistakes a wireframe for finished art.

- **Paper.** Light: warm off-white paper with dark warm-grey marker. Dark: dark slate paper with chalk-white marker. The app follows the system's light or dark setting unless Settings, Appearance says Light or Dark (Files). Every colour is a token in `web/tokens.css`, in both versions.
- **Marker.** Strokes are flat and a little heavier than a hairline: no shadows, no gradients. Fills are the paper or a light wash of the marker colour.
- **Handwriting.** Text in the wireframes (Screens and Play) uses Patrick Hand (SIL Open Font License), bundled with the app so it works offline. Text on the flow canvas (node, link and area labels), menus, panels, dialogs, palette names and the History and Bin lists use the plain system font.
- **Chrome.** The top bar, panels and dialogs use the paper tones of the same tokens.

## Flow

Four node types on a canvas:

| Node | Shape | Means |
|---|---|---|
| Action | circle | Something the user can do on a screen ("Play now", "Settings") |
| Screen | a screen: outline, an empty header bar and footer bar, the name in the blank middle | Something the user sees ("Main menu") |
| Condition | diamond | A branch on a named condition ("Developer mode") |
| Note | sticky note with a folded corner, multi-line text | An explanation. Play ignores it |

Rules:

- An action leaves exactly one screen (the screen it is on) and leads to one screen or one condition.
- A condition names one condition and has two exits, true and false, each to a screen or an action.
- One screen is the start screen; the first screen made is the start until another is marked. Its marker is a triangle left of the node with "Start" written left of the triangle on the same line, fully visible.
- A note can be linked to any node with a dotted line and no arrowhead, from its handle like any link. A note link follows none of the link rules above, and Play ignores it. A note is renamed (its text edited) by a double press or in the panel's Text field, which takes several lines.
- Nodes are added from a toolbar whose buttons show each node's shape, its name in the tooltip (named where they land, at the view centre), dragged, renamed in place (double-click) or in the properties panel (a Name field for any selected node), connected by dragging from a node's edge handle to another node (a refused link shows the rule's reason; a condition's first exit is true, its second false, and the link's menu swaps them; a link can be selected and deleted), and deleted. A condition node shows the condition it tests and edits it from its context menu; the start screen carries a marker and "Make start screen" in its context menu. A drag from a node's handle released on the same node does nothing and shows no notice.
- **Toolbar.** The toolbar floats over the canvas, at its top left to start: one vertical column of icon buttons under a grip, top to bottom screen, action, condition, note, area, fit view, then the two switches Hide actions and Animate links. Each button shows its name and hotkey in its tooltip. Dragging its grip moves it anywhere inside the canvas; the place lasts for the session.
- **Hide actions.** A toolbar switch that shows the screens alone: action and condition nodes and their links are hidden, and each action is drawn as one arrow from its screen to every screen it reaches (through conditions), labelled with the action's name. Screens, notes and areas can still be selected, moved and edited; links cannot be drawn until actions show again. The switch lasts for the session and starts off.
- **Animate links.** A one-way link shows a slow dash pattern moving from its start to its end: a dashed or dotted line moves its own dashes, a solid line draws a lighter dash over itself. A link's settings have Animate (on for a new link); the toolbar switch Animate links turns all animation off or on for the canvas, lasts for the session and starts on. A both-ways link and a note link never move.
- **Duplicate.** Cmd-D copies the selected nodes and areas and the links among them, one grid step down and right, and selects the copies, in one undo step. A copied screen gets a copy of its screen layout; its generated elements belong to the copied actions, and those of actions not copied become plain elements. An action copied without its screen leaves the same screen as the original and gets a new button there. Links to nodes outside the selection are left out.
- **Anchors.** Every node has eight anchor points: on a screen, note or area its corners and side midpoints; on an action every 45° around the circle; on a condition its four tips and the midpoints of its four edges. While a link end is dragged (a new link or a reconnect), the anchors of the node under the pointer show. Released within 16 screen px of one, the end attaches to that anchor and stays on it when either node moves or resizes; released elsewhere on the node it is free and aims at the node's centre as before. Anchors are saved with the link.
- **Link labels.** A double press on a link edits its label in place, and the link's settings have a Label field. The label is drawn at the middle of the line on a paper patch. A condition's exits show "true" and "false" until renamed; a renamed label stays with its link when Swap swaps the exits.
- **Colours.** A node or area has Fill and Line colours in the properties panel, a link a Line colour, each picked freely or set to none (the default: paper fill, marker line), with an opacity beside it (Screens, Colour). They are saved with the flow and show the same in light and dark. Hover and selection still draw over them.
- **Pan and zoom.** As in diagram tools: two-finger scroll or the wheel pans, Space-drag or a middle-button drag pans, pinch or Cmd-wheel zooms around the pointer, Cmd-= and Cmd-- zoom around the view centre, Cmd-0 fits the view.
- **Several at once.** Shift-click adds a node or area to the selection or takes it out; a drag on empty canvas draws a selection box that selects every node it touches and every area whose title bar it touches; Cmd-A selects every node. Dragging any selected node moves the whole selection, and Delete removes it, each one undo step. The properties panel shows a single selected node's properties, and with several selected the count.
- **Grid.** A dragged node or area snaps its top-left corner to the dot grid; holding Alt while dragging places it freely.
- **Bends.** Dragging a link's line adds a bend point there and moves it; a selected link shows its bend points, each dragged on its own; a double press on a bend point removes it. Bends are saved with the link and move with the selection.
- **Reconnecting.** A selected link shows a handle at each end. Dragging an end onto another node moves that end there, under the link rules: a refused move shows the rule's reason and leaves the link as it was. Dropped on empty canvas, the end goes back.
- **Hotkeys** (Flow, ignored while typing): S adds a screen, A an action, C a condition, N a note, R arms an area; F fits the view; H switches Hide actions; Cmd-D duplicates; Delete or Backspace removes the selection; Escape clears it.
- **Adding from a link.** A link dragged from a node's handle and dropped on empty canvas opens a small popup at the drop point listing the node types the link rules allow from that node. The picked one is created there, named, and linked, in one undo step. Escape or a click elsewhere drops the link and adds nothing; with no type allowed the popup shows the rule's reason.
- **Resizing nodes.** A selected node has a handle at its bottom-right corner; dragging it resizes the node with its top-left corner fixed, and the size is saved with the flow. A screen is at least 120 × 48. An action stays a circle, its diameter set by the drag, at least 48. A condition is a diamond of any width and height, at least 64 × 48. A label wraps to fit its node, breaking only between words: a word wider than the node shrinks the whole label's text, down to 12 px, before it is broken inside, and the label is cut with an ellipsis only when it still does not fit.
- **Selection.** A selected node or area shows a dashed outline a few pixels outside its shape.
- **Link settings.** Selecting a link shows its settings in the properties panel: label, direction (one way or both ways), Flip (reverses it, refused with the rule's reason when the reversed link breaks a rule), line (solid, dashed, dotted), weight (normal, bold), Animate and line colour.
- **Properties panel.** A selected node or link shows only its own fields (an action keeps "Sets to true when clicked"). The flow's condition list, with Remove on names no node uses, shows when nothing is selected. A both-ways link has an arrowhead at each end and is a drawing only: Play follows a link from its start to its end. A condition's link keeps its "Swap true and false" item.
- **Areas.** "+ Area" in the toolbar, then a drag on the canvas, draws an area: a named, tinted rectangle behind the nodes. Dragging its title bar moves it with every node whose centre is inside it; its corner handle resizes it and moves no node; it is renamed like a node; deleting it leaves its nodes. Areas are saved with the flow.
- **Look.** The canvas is dotted paper that pans and zooms with the flow. Nodes, links and arrowheads are drawn flat in marker (see Look) with a 1.5 px stroke (a bold link 2.5), labels in the plain system font. A hovered node or link draws its stroke darker; the selected one is drawn in the accent.

## Screens

Every screen node has a screen. A new screen node creates its screen; the screen editor shows a list of screens and one canvas.

- **Layout is flex.** A screen is a tree of elements laid out the way UI Toolkit lays out (flexbox), so the later export maps one to one. The screen itself is the root container. Every element, components included, can hold child elements; a component's own drawing (its label, knob, lines) sits behind its children, which flow inside its box.
- **Relative or absolute.** Each element is `relative` (in the flow of its parent's flex layout; the default for a new element) or `absolute` (taken out of the flow and placed by its offsets from the parent's edges). Setting an element to relative clears its four offsets in the same undo step, so it goes back to its place in the flow; a file holding offsets on a relative element drops them when it opens.
- **Layout settings.** The properties panel shows the selected element's layout, with UI Toolkit's names and defaults (an unset value is the default and is not saved):
  - Position: relative or absolute; left, top, right, bottom (auto, px or %), used when absolute.
  - Size: width and height (auto, px or %), min and max width and height. A Unit setting, px or %, says which unit the corner handles, the split handle and new sizes write; switching it converts width and height from the element's measured box in one undo step (auto stays auto). The unit is Flow Builder's own, saved with the element and not a UI Toolkit setting. A new relative visual element is in %, everything else in px.
  - As a container, for its children: direction (column, row, column-reverse, row-reverse; default column), wrap (nowrap, wrap, wrap-reverse), justify content (flex-start, center, flex-end, space-between, space-around), align items (flex-start, center, flex-end, stretch; default stretch), align content (flex-start, center, flex-end, stretch).
  - As an item in its parent: align self (auto, flex-start, center, flex-end, stretch), grow (default 0), shrink (default 1), basis (auto, px or %).
  - Spacing: margin and padding, each side on its own. UI Toolkit has no gap, so spacing between children is margin.
  - Colour: every element's fill, line and text colour, each picked freely or set to none (the default: the component's own drawing). Each has an opacity beside the picker, 0 to 100 % (default 100), saved in the colour as `#rrggbbaa` (`#rrggbb` while fully opaque). They are saved as UI Toolkit's `backgroundColor`, `borderColor` and `color` and show the same in light and dark. A positive button starts with a light green fill and green line, a negative button with red, from the tokens in both themes, until a colour is set.
- **Screen properties.** The screen has its own properties, apart from any element's: canvas size, the root's container settings and its padding. They show when the screen is selected (a click on empty canvas, or the Screen row in the layer tree) and when nothing else is selected. With an element selected, the panel shows only that element's properties.
- **Layers.** A box of its own, apart from the screen list's and the palette's, shows the selected screen's elements indented under their parents, each marked relative or absolute. A row with children folds open or closed by its arrow, as palette groups do; all start open, the state lasts for the session, and selecting an element inside a folded row opens its ancestors. A click selects any element; dragging a row reorders it or moves it into another element.
- **Layers dock.** Dragging the Layers box by its heading docks it in the left column, between the screen list and the palette (the default), or in the right column, below the properties panel; a marker shows where it lands. Where it is docked is the app's own setting (Files, Settings), not the flow's.
- **Percent shares.** Relative children in % of one container share its main axis (width in a row, height in a column): a new one splits it equally with its % siblings and fills the cross axis (100 %). Deleting one or moving it out stretches the rest in proportion to fill it again. Changing the container's direction swaps the width and height of its % children, so the split turns with it. Siblings in px are left alone and keep their place; a parent with both can overflow, which shrink settles as in UI Toolkit. Each of these is one undo step with the change that caused it.
- **On the canvas.** A click selects the outermost element under the pointer below the current level; a double press steps one level in, to the child under the pointer. Dragging a relative element shows an insertion line in the container under the pointer and dropping puts it there (reordered among its siblings or moved into that container). Dragging an absolute element changes its left and top offsets, on the 8 px grid. The corner handles set width and height in the element's unit (Layout settings, Size). Where two relative % siblings meet along their container's main axis, a split handle (the shared edge, 6 screen px either side) moves the edge: one grows as the other shrinks, their sum stays, each keeps at least 5 %, values snap to whole percent and show beside the edge during the drag. Arrow keys nudge an absolute element (1 px, Shift 10) and move a relative one a place earlier (up, left) or later (down, right) among its siblings. Every change is one undo step.
- **Generated elements.** Each action leaving a screen puts one button on it, labelled with the action's name, added as the last relative child of the screen root. Renaming the action renames the button. The element can be moved, resized, given children, have its layout changed and be changed to another clickable type (button, positive, negative, toggle, checkbox, list item, card). Deleting it in Screens deletes its action from the flow too, in the same undo step; the properties panel says so beside Delete. Deleting an element deletes its children, and the actions of any generated elements among them.
- **Leads to.** A clickable element shows a "Leads to" list in the properties panel: none, then every other screen in the flow. On a plain element, picking a screen adds an action on this screen node named by the element's label, links it to that screen, and makes the element that action's generated element (no second button is added), in one undo step. On a generated element the list shows its action's target, and picking another moves the action's link; none deletes the action and leaves the element plain. An action whose link leads to a condition shows that condition, greyed, and is changed in Flow.
- **Copy, paste, duplicate.** Cmd-C copies the selected elements with their children, Cmd-V pastes them after the selected element as its next siblings (or as the last children of the root when nothing is selected), Cmd-D duplicates the selection in place. The copy lasts for the session and pastes into any screen. A copy of a generated element is a plain element of the same type with no action. Each paste or duplicate is one undo step. Ignored while typing.
- **Element menu.** A right-click on an element, on the canvas or in the layer tree, selects it and opens a menu: Copy, Paste, Duplicate, Set as standard for <type>, Reset to standard (only when the element sets a style of its own), Reset standard for <type> (only when the type has one), Delete.
- **Several at once.** Shift-click on the canvas or a layer row adds an element to the selection or takes it out. With several selected, the properties panel shows the fields they share; a field whose values differ is blank, and a value set there applies to every selected element in one undo step. Delete, copy, duplicate and the arrow keys act on all of them; a drag moves the pressed element only.
- **Tab in the panel.** Tab and Shift-Tab move between the properties panel's fields in reading order, and focus stays in the panel after a value is applied.
- **Standards.** Each component type can have a standard: how that type looks everywhere in the project. "Set as standard for <type>" makes the right-clicked element the standard: its layout settings and colours (all but position and its four offsets), its label, its items and its children.
  - **Linked style.** Every element of that type follows the standard's layout settings and colours, the elements already placed included, except the settings the element sets itself. A setting resolves in order: UI Toolkit's default, the catalogue's size, the standard, the element's own. Changing a standard changes every element that follows it, in one undo step.
  - **Own settings.** In the properties panel a setting that comes from the standard shows greyed, and one the element sets itself shows plain. Emptying a field, or None on a colour, clears the element's own value, so it follows the standard again. A value equal to the standard's is not stored as the element's own. "Reset to standard" clears every own setting but position and offsets, in one undo step.
  - **Starting content.** A new element of that type, from the palette, starts with the standard's label, items and a copy of its children. A generated button takes its action's name as its label and still gets the children. Label, items and children are not linked: changing the standard leaves those of placed elements alone.
  - **Pattern pieces and copies.** A pattern piece keeps the pattern's own layout as its own settings and follows the standard for the rest. A copy or paste keeps the original's own settings.
  - **Reset standard for <type>** removes the standard: elements of that type fall back to the catalogue, keeping their own settings.
  - **The project.** The flows folder is the project. Its standards are kept in the library (Files), so every flow in the folder uses the same ones, and the palette draws each component as its standard.
- **Zoom and pan.** The canvas starts fitted to the screen. Two-finger scroll or the wheel pans, Space-drag or a middle-button drag pans, pinch or Cmd-wheel zooms around the pointer (25 % to 400 %), Cmd-= and Cmd-- zoom around the centre, Cmd-0 fits. A small bar at the canvas's bottom right shows −, the zoom in percent and +; a click on the percent fits. Each screen opens fitted.
- **Paper.** The screen in Screens is dotted paper like the Flow canvas, a dot every 16 screen px at 100 %, scaling with the zoom. Play shows no dots.
- **Components** are low-fidelity wireframe pieces drawn in marker on paper, with handwritten text (see Look), dragged from a palette: label, heading, paragraph, button, positive button, negative button, toggle, checkbox, radio group, dropdown, text field, slider, progress bar, image placeholder, icon, divider, list, tabs, panel, and visual element. A visual element is UI Toolkit's plain `VisualElement`: an empty container with no drawing of its own except its background colour, outlined dashed in Screens only. A file that holds a group (saved before it was renamed) opens with visual elements in its place. A new component is a relative child with its catalogue width and height in px. Dropped from the palette it goes where the insertion line shows; clicked, it is added as the last child of the selected element, or of the screen root. Each can be moved, resized, relabelled and deleted.
- **Patterns** are small element trees inserted together, in one undo step named "Add pattern <name>": popup (an absolute dimmed backdrop filling the screen, with a centred panel holding a title, body text and a close button), confirm dialog, header bar, tab bar, settings row (label and toggle in a row), list with items, card grid (wrapping row), toast. They are dragged or clicked in from the palette's Patterns section like a component. A pattern is one element with children, so the canvas selection rule above applies: a click selects the whole pattern, a double press steps in.
- **Older files.** A screen saved before flex layout is reflowed when the file opens: its elements become relative children of the screen root in a column, top to bottom by their old position (left to right where tied), each keeping its width and height in px; the pieces of one old pattern go into one visual element in their place. Layouts change and are fixed by hand. The next save writes the new form.
- **Palette.** Each component and pattern shows a small picture of itself, drawn by the wireframe renderer from the project's standards, beside its name. Each group folds open or closed by clicking its heading; all start open, and the state lasts for the session.
- **Canvas size:** a preset per screen, starting at 1920 × 1080; also 1280 × 720 and 390 × 844 (phone portrait).

## Conditions

Conditions are named true/false states belonging to the flow.

- A condition node names one. The flow's condition list shows every name used.
- In play, a conditions panel lists each condition with its value. A value set there is saved with the flow and stays until changed.
- An action can set one or more conditions to true when it is clicked in play: selecting an action in Flow shows a checklist of the condition names, "Sets to true when clicked".
- A name that no node uses any more stays listed, greyed, until it is removed; its value stays in the file meanwhile.
- When play reaches a condition node, it follows the true or false exit by the condition's current value.

## Play

Starts at the start screen, or at the screen selected in the flow. Clicking an element linked to an action follows that action's link: to a screen, or through conditions until a screen is reached. Inputs respond to the pointer: a toggle or checkbox flips, a radio group picks the clicked item, a dropdown opens its item list and shows the picked item, tabs select the clicked tab, a slider's knob follows a drag, and a text field takes typing. Their state lasts while Play stays open and is never saved. An input linked to an action changes its state and then follows the action. Other components do nothing. A back control returns to the previous screen. A link that leads nowhere shows a short note on the screen instead of moving, and the click changes nothing (its conditions are not set). Only the clicked action sets conditions, not an action passed on the way from a condition's exit. A loop of conditions and actions that never reaches a screen is a dead end too. Play shows the conditions panel beside the screen, and the screen it shows is the selected screen, so switching to Flow highlights it.

## Deleting, the bin and history

- Deleting a screen node moves it to the bin with its screen layout and the actions leaving it. Restoring puts them back; links to nodes that no longer exist are dropped.
- Deleting an action removes it and its element from its screen.
- Every change is recorded. Undo and redo step through them (Cmd-Z, Shift-Cmd-Z, in every mode, but not while a text field has focus or a dialog is open), and a history panel lists the changes by name so one can be returned to. History and Bin open from the top bar.

## Files

- A flow is one JSON file in the flows folder, `Flow Builder` in the user's Documents folder by default (`~/Documents/Flow Builder/` on macOS, `Documents\\Flow Builder\\` on Windows).
- File menu: new, save (Cmd-S), open from the flows folder, export. Export saves a copy of the flow file where the user picks, through the system save dialog (in the app; under `npm start` the browser downloads it).
- New and save ask for a name; a name that is refused or already used is asked again with the reason. An unsaved dot shows by the name, and New or Open ask before discarding changes.
- The File menu opens in front of every view and panel.
- **Settings.** The File menu's last item, Settings, opens a small dialog with one option for now: Appearance, System (the default), Light or Dark. Where the Layers box is docked in Screens is kept the same way, without a dialog option. A change applies at once and is the app's own, not the flow's: it is kept in `.flowbuilder-settings.json` in the flows folder, which is never listed as a flow, and applied before the page first draws.
- **Library.** The project's standards (Screens, Standards) are kept in `.flowbuilder-library.json` in the flows folder, which is never listed as a flow. A change to a standard is written to it at once, undo and redo included, without waiting for a save. The open flow still shows its unsaved dot, since its copy of the standards changed (below). A new flow starts with the library's standards. Opening a flow: for a type the library has, the library's standard wins and the flow's elements follow it; a type only the flow has a standard for is added to the library. A flow file saved before standards existed brings its type defaults in the same way, as standards with style only. When a flow opens, an element setting equal to what it would inherit is dropped, so it follows the standard from then on.
- The flow file keeps a copy of the standards it uses, refreshed at each save, so the file alone says how every element looks: an element's saved style holds only its own settings, and its type's standard holds the rest.
- Clicking the flow's name in the top bar renames it in place. A saved flow is written under the new name and its old file removed, in one step; a refused or used name is asked again with the reason. An unsaved flow keeps the name for its first save.
- The file holds the flow, the screens, the standards, the bin, the condition values and the start screen. History is kept for the session only.

## Data

Flow files and the library on disk, in the flows folder, kept until Tabu deletes them. No personal data. The server listens on 127.0.0.1 only: on a free port inside the app, on 4327 with `npm start`.

## Changelog

- 2026-12-08, EPIC-013: project standards, linked: a right-clicked element sets its type's standard for the whole flows folder, kept in a library file; placed elements follow its style except settings of their own; replaces type defaults per flow that only new elements took (Screens, Files, Data).

- 2026-12-07, EPIC-011: from Tabu's recorded session: layers in a box of their own that folds and docks left or right, a px or % unit per element, % children sharing their container with a split handle between them, an opacity on every colour (Screens, Flow, Files).

- 2026-12-06, EPIC-009: from Tabu's recorded session: screen nodes drawn as screens, the start marker beside the node, notes, a vertical icon toolbar, Hide actions, animated links, duplicate in Flow, anchors, link labels, colours on nodes, links and areas, word-wise label wrapping, the condition list only with nothing selected (Flow); Space and middle-drag pan, multi-select, Tab in the panel, fill, line and text colours with green and red positive and negative buttons, colours in type defaults (Screens); inputs respond in Play (Play).

- 2026-12-06, EPIC-001: Settings in the File menu, with Appearance (System, Light, Dark); replaces always following the system (Look, Files).

- 2026-12-06, EPIC-007: Flow works like a diagram tool: floating toolbar with hotkeys, scroll pans and pinch zooms, multi-select with a selection box, grid snap, link bends and reconnecting, every node resizable, thinner strokes; flow canvas labels in the plain system font, wireframes keep Patrick Hand (Look, Flow). Screens: relative clears offsets, Leads to, deleting a generated element deletes its action, copy, paste and duplicate, an element menu, defaults per type, zoom and pan, dotted paper (Screens).

- 2026-12-06, EPIC-006: group renamed visual element, with a background colour; the screen gets its own properties, apart from the selected element's (Screens).

- 2026-12-06, EPIC-005: screens are flex layouts in UI Toolkit's model: an element tree, relative or absolute elements, the layout settings, a layer tree, canvas gestures, patterns as trees, and older files reflowed; replaces fixed x, y placement and first-free-slot buttons (Screens).

- 2026-12-06, EPIC-004: the marker-on-paper look, light and dark, with a bundled handwriting font on the canvas and in the wireframes, replaces the soft-shadow grey look (Look, Flow, Screens).
- 2026-12-06, EPIC-004: toolbar shapes, rename in the panel, adding from a link, resizing screens, dashed selection, link settings, areas and the canvas look (Flow); palette pictures and folding groups (Screens); File menu in front and renaming a flow by its name (Files).

- 2026-12-06, EPIC-002: pattern insertion and selection written down (Screens).
- 2026-12-06, EPIC-002: linking gestures written down (Flow).
- 2026-12-06, EPIC-002: flow canvas gestures written down (Flow).
- 2026-12-06, EPIC-002: File menu behaviour written down (Files).
- 2026-12-06, EPIC-002: Electron desktop app for macOS and Windows replaces the AppleScript launcher and the browser (Starting the app, Platforms, Files, Data).
- 2026-12-06, EPIC-002: first version of this document, from the interview brief.
- 2026-12-06, EPIC-002: undo shortcuts stay out of text fields and dialogs; History and Bin panels open from the top bar (Deleting, the bin and history).
- 2026-12-06, EPIC-002: the conditions panel lists names no node uses any more, greyed, with Remove (Conditions).
- 2026-12-06, EPIC-002: Play rules written down: a dead end changes nothing, only the clicked action sets conditions, loops end as dead ends (Play).
