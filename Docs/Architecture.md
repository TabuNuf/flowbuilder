# Architecture

Flow Builder is built from modules wired in one composition root. The general rules are in `Docs/Standard/Core/03-Design.md`; this file holds this project's instance of them. Planned in EPIC-002; the build tasks fill the Modules list and the class diagram.

## Layers

| Tier | Modules | May reference | Never references |
|---|---|---|---|
| Domain | `src/domain/` (`flow`, `screens`, `editor`), also loaded by the page | lower domain modules only; no `node:` built-ins, no DOM | the store, the server, `web/` |
| Adapters | `src/store/` (flow files) | the domain, `node:fs`, `node:path`, `node:os` | the server, `web/` |
| Interface | `src/server/`, `web/` (shell, flow editor, screen editor, play) | the Editor facade for every change of state; pure functions and frozen constants from a domain module's `index.js`; `web/` talks to the server over HTTP only | the store, each other's internals |
| Desktop shell | `electron/` (window, app life, save dialog) | `src/root.js` and the `electron` package; `web/` only as the URL it loads | the domain, the store and the server directly |
| Composition root | `src/root.js`, `bin/server.js`, `electron/main.js`, `web/main.js` | everything | |

Module order, low to high: flow → screens → editor → store → server, web → root → electron. Inside `web/`, `wireframe`, `viewport`, `colour-field` and `panel` are the page modules below the others: `wireframe` is imported by the screen editor and Play, `viewport` and `colour-field` by the two editors, `panel` is a stylesheet only whose classes every panel uses, and none imports another page module. Every other page module is wired by the root and imports no sibling. Each page module owns its stylesheet (`web/<module>/<module>.css`, linked from `index.html`); `web/styles.css` holds only the page base.

Only `electron/` may import the `electron` package. `src/` and `web/` import no package at all, so the server runs the same under `npm start`, under the tests and inside the app.

Page modules change the flow and screens only through the Editor's named commands. They may also import pure functions and frozen constants from a domain module's `index.js` (navigation, condition lists, file name checks, the component and pattern catalogues), so the page and the server share one copy of each rule. Decided by Tabu at the EPIC-002 close, 2026-12-06.

The domain is plain ES modules with no Node or browser APIs, so the server serves `src/domain/` to the page and both run the same rules.

## How the boundaries are enforced

`test/boundaries.test.js` reads every `import` in `src/`, `bin/`, `web/` and `electron/` and fails when a module imports a tier it may not, per the table above. `test/tokens.test.js` fails on a literal colour in `web/` outside the token blocks.

## Modules

Filled by the build tasks: one line per module, its job, its public surface, what the root gives it.

| Module | Job | Public surface | Given by the root |
|---|---|---|---|
| `src/domain/flow/` | The flow graph, Play's navigation rules (`next`, `startScreenId`, and `screenArrows(flow)`: one `{from, to, actionId, label}` per action and screen it reaches through conditions, for Flow's Hide actions, in `navigate.js`), and `checkFlowFileName` (the pure first check of a flow file name) (screen, action, condition and note nodes, links; a link with a note on either end is a note link, `note: true`, no exit, never counted by the link rules or followed by `next`, always one way), the link rules and link style (`linkrules.js`), the link list and its changes (`links.js`, `LinkList`), a node's own fields (`nodes.js`: make, name, place, size, condition, sets, the file check), fill and line colours on nodes, areas and links (`colours.js`: `#rrggbb` lower-case, absent for none), condition name helpers and `ConditionValues`, the true/false value of each name (`conditions.js`), areas (`areas.js`, saved as the optional top-level `areas`), the bin, JSON round trip | `next(flow, actionId, conditions)` → `{screenId, conditions}` or `{deadEnd, conditions}`, `startScreenId(flow, selectedId)`, `conditionEntries(flowJson)` (every used name and the unused ones kept in the file, with values); `allowedTargets(flow, fromId)` (the node types the link rules allow as a new target), `LINE_STYLES`, `WEIGHTS`, `MIN_SCREEN`, `MIN_ACTION`, `MIN_CONDITION`, `MIN_NOTE`, `linkText(link)` (its label, else a condition exit's "true" or "false"); `MIN_AREA`; `FlowGraph`: `addArea`, `renameArea`, `resizeArea`, `removeArea`, `moveArea` (with the nodes whose centre is inside), `shiftArea` (the area alone), `areas()`, `addNode`, `renameNode`, `moveNode`, `resizeNode(id, w, h, x?, y?)` (any node: a screen at least 120 x 48, a condition at least 64 x 48, a note at least 120 x 64 (made at 200 x 120, its name the text with line breaks), an action a circle of at least 48; x and y, when given, are the new centre), `addLink`, `addLinkedNode` (node and link in one step), `setLinkStyle` (`both`, `line`, `weight`, `label` (trimmed, empty clears), `animate` (absent means true), `color`; a refused patch changes nothing), `setLinkAnchor(id, end, anchor|null)` (0 to 7, 0 the top-left then clockwise; saved as `fromAnchor`, `toAnchor`; a reconnected end loses its anchor, a flip swaps them), `setNodeColors(id, {fill, line})`, `setAreaColors(id, {fill, line})` (null clears), `copyNode(id, dx, dy)` and `copyArea(id, dx, dy)` (new id, every other field kept, links left to the caller), `flipLink`, `removeLink`, `removeNode(id, layout)`, `restore(binId)`, `setStartScreen`, `setNodeCondition`, `setActionSets`, `setCondition`, `removeCondition` (only a name no node uses), queries returning copies, `toJSON()`, `FlowGraph.fromJSON(data)`; a refused change returns `{ok: false, reason}` | |
| `src/domain/screens/` | One screen per screen node, kept in step with the flow by `sync(flow)`: each screen is `{size, root}`, a tree of elements under the root container, laid out as UI Toolkit lays out (flexbox); a generated button is appended as the last child of the root. The style table and length parsing (`layout.js`), pure tree walks and `insertAt` (`tree.js`), the edits of one element's own fields, given the element ScreenSet found (`elements.js`: style, size check, label, items, type, action link), the share rule for relative children in % of one container (`shares.js`: a newcomer splits the main axis equally and fills the cross axis, a delete or move out stretches the rest in proportion, a row/column change swaps width and height; run by ScreenSet inside the command that caused it), the reflow of older flat files and `loadScreen`, which reads a saved screen in either form (`migrate.js`, run by `fromJSON` and `put`); each type's standard (`standards.js`, `Standards`), how an element's settings resolve and the drop of own values equal to the inherited ones (`resolve.js`, `Resolver`: UI Toolkit default < catalogue `style` < standard < own, `unit` likewise), the making of new elements, pattern pieces and copies, with the id counter (`maker.js`, `Maker`: `fresh` starts from the standard's content), the share rule kept across a restyle that moves nothing (`restyle.js`, `watchShares`: a standard set or cleared, a reset); the component and pattern catalogues and the canvas sizes | `ScreenSet`: `sync(flow)`, `get(screenId)` (the resolved screen: every element's `style` resolved, `unit` `'%'` or absent, and `own`, the keys it sets itself, `'unit'` included), `layout(screenId)` (the saved form, own settings only, what `put` takes back), `ids`, `put`, `setSize`, `addElement(screenId, type, {parentId, index, label})` (starts with the type's standard label, unless `label` is given, its items and fresh copies of its children; a generated button takes the action's name and the children), `insertPattern(screenId, patternId, {parentId, index})` (one subtree; returns the root id), `pasteElements(screenId, subtrees, {parentId, index})` (copies with new ids, a generated element pasted plain; returns the new root ids), `duplicateElements(screenId, ids)` (each copy as the next sibling), `placeElement(screenId, id, parentId, index)` (index among the new siblings; never into its own subtree), `setElementStyle(screenId, id, partial)` (null clears an own value; a value equal to the inherited one is not stored; the root takes container settings and padding only), `resizeElement` (width and height in px), `setElementUnit(screenId, id, unit, {box, parent})` (an element's own `unit` is `'%'`, `'px'` only over a standard in %, or absent; converts width and height from the measured box in one step, auto stays auto; a new relative visual element starts in %, sized by the share rule), `setElementLabel`, `setElementItems`, `setElementType`, `removeElement` (the subtree; returns `actionIds`, the actions of the generated elements in it), `setElementAction(screenId, id, actionId|null)` (a plain clickable element adopts an action, or a generated one is made plain; `sync` then adds no second button, `sync.js` holds its reconcile), `setStandard(type, element)` (`element` is `{style, unit?, label?, items?, children?}`: the style as given, all but position and offsets; label and items when they differ from the catalogue's; children as plain subtrees, own settings only, no ids or action links), `clearStandard(type)` (every element of the type restyles at once; own values equal to the new inherited ones are dropped), `resetToStandard(screenId, ids)` (clears every own key but position and the four offsets; a % share keeps its size), `standards()` (type to one flat entry: every style key but position and offsets that differs from the catalogue, `unit` when %, and `label`, `items`, `children` when set; a style-only entry is the older form and stays valid), `toJSON()` (own settings only, plus an optional top-level `standards`), `ScreenSet.fromJSON(data)` (an old file's `defaults` load as standards; own values equal to the inherited ones are dropped); `STYLE` (key → kind, group, name, values or keywords, default; includes the colours `backgroundColor` (Fill), `borderColor` (Line) and `color` (Text), group appearance, each a `#rrggbb` or `#rrggbbaa` string kept lower-case (an alpha of ff is stored as `#rrggbb`), checked by the flow domain's `cleanColour`; standards keep them), `STYLE_KEYS`, `ROOT_STYLE_KEYS`, `parseLength`, `checkStyle`, `styleDefault`, `resolveStyle`, `ROOT_ID`, `flatten`, `findElement`; `COMPONENTS` (each with its starting `style`; includes `visualElement`, UI Toolkit's plain container, drawn as nothing but its `backgroundColor`; a saved `group` loads as one), `PATTERNS` (each a `root` tree), `SIZE_PRESETS`, `DEFAULT_SIZE`, `CLICKABLE_TYPES`; a refused change returns `{ok: false, reason}` | |
| `src/domain/editor/` | The editor facade: holds the flow and screens, applies every change as a named command, syncs the screens, records session-only undo history (200 entries) | `Editor`: commands (`addNode`, `renameNode`, `moveNode`, `resizeNode`, `moveNodes(moves, areaMoves?, linkMoves?)` and `removeNodes(ids, areaIds?)` (a selection as one entry), `setLinkPoints(id, points)` (a link's bend points), `reconnectLink(id, end, nodeId)` (one end of a link to another node, under the link rules), `addLinkedNode`, `setLinkStyle`, `setLinkAnchor`, `setNodeColors`, `setAreaColors`, `duplicateNodes(ids, areaIds)` (`duplicate.js`: copies 20 px down and right with the links whose both ends are copied, bends shifted; a copied screen's layout pasted with new ids, its generated elements given the copied actions, the others plain; an action copied alone is linked from its screen, so sync gives it a button; returns `{ids, areaIds}`), `flipLink`, `addArea`, `renameArea`, `resizeArea`, `removeArea`, `moveArea`, `addLink`, `removeLink`, `removeNode`, `restoreFromBin`, `setStartScreen`, `setNodeCondition`, `setActionSets`, `setCondition`, `removeCondition`, `setCanvasSize`, `addElement`, `insertPattern`, `placeElement`, `setElementStyle`, `resizeElement`, `setElementLabel`, `setElementItems`, `setElementType`, `removeElement`, `pasteElements`, `duplicateElements`, plus the compound ones the page needs: `renameConditionNode`, `swapExits` (the remade links keep label, style, colour, bends and anchors), `clickAction`, `moveElements`, `nudgeElements`, `setElementRect`, `setElementsStyle(screenId, ids, style)` (one style change on several elements), `arrowElements(screenId, steps)` (the arrow keys on several: offsets or sibling places, one entry), `setStandard(type, element)` ("Set as standard for <type name>"), `clearStandard(type)` ("Reset standard for <type name>"), `resetToStandard(screenId, ids)` ("Reset to standard"), `linkElement(screenId, elementId, targetId|null)` (`link-element.js`: Leads to across flow and screens in one step), `removeElements` (a generated element, or a parent of one, takes its action with it in the same step; move, nudge and delete name the one element they touch, or say "group"; delete takes whole subtrees); the generic `run` is private, so no page module changes state except through a named command; the flow commands live in `commands.js`, the screen ones in `screen-commands.js`, the labels and the one-entry loop they share in `labels.js`), `undo`, `redo`, `entries()`, `jumpTo(i)`, `index`, `canUndo`, `canRedo`, `state()` (flow, screens as resolved trees with `own`, standards, conditions), `onChanged(handler)`, `load(json)`, `reset()`, `adoptStandards(standards)` (the library's standards as the current flow's starting state: the library wins per type, types only the flow has stay, each changed type restyles as by `setStandard`; the history restarts from the merged state, so no undo step; emits kind `standards`, never `load`; returns the merged set), `toJSON()` | |
| `src/store/` | Flow files in the flows folder (created on first save): list, read, write, rename; resolves every path and refuses anything outside the folder | `FlowFolder(dir)`: `list()`, `read(name)`, `write(name, text)`, `rename(from, to)`; throws `FlowFileError` with `code` `bad-name`, `outside`, `not-found` or `exists` | the folder |
| `src/store/` settings | The app's own settings in `.flowbuilder-settings.json` in the flows folder (never listed as a flow); unknown keys and bad values fall back to defaults | `SettingsStore(dir)`: `read()`, `write(data)` → `{appearance: 'system' \| 'light' \| 'dark', layersDock: 'left' \| 'right'}` | the folder |
| `src/store/` library | The project's standards in `.flowbuilder-library.json` in the flows folder (never listed as a flow), shared by every flow; each entry is checked by the screens domain (`cleanStandards`), a bad one dropped; written through a temp file and a rename | `LibraryStore(dir)`: `read()`, `write(data)` → `{standards: {type: flat entry}}` (a missing or unreadable file reads as `{standards: {}}`) | the folder, the screens domain |
| `src/server/` | Serves `web/` at `/` (fonts in `web/fonts/` as `font/ttf`) and the domain at `/domain/` on 127.0.0.1; the settings API `GET` and `PUT /api/settings`; the library API `GET` and `PUT /api/library` (`{standards}`; 413 past 1 MB, 400 for a body that is not JSON); the flow files API `GET /api/flows`, `GET` and `PUT /api/flows/<name>`, `POST /api/flows/<name>/rename` with `{to}` (409 when the name is used); refuses writes with a foreign Host or Origin; `body.js` is the one `readBody(req, maxBytes)` both APIs read bodies with (flows 20 MB, library 1 MB, settings 64 KB) | `createServer({webDir, domainDir, flows, settings, library})` returning `listen(port)` → `{url, close()}` | web, domain, the `FlowFolder` |
| `web/shell/` | Top bar (a slot for the File menu, Flow, Screens, Play, then the History and Bin buttons), mode switching, the panel dock, `isMod`, `isFree` (Alt) and `hasModifier` helpers, and the undo and redo keys (Mod-Z, Shift-Mod-Z; ignored while a text field has focus or a dialog is open) | `createShell({container, modes, panels, editor, selection})` → `select(name)`, `fileSlot`; `isMod(event)`, `isTyping(event)` (true while a text field has focus or a dialog is open; the mode modules get it from the root); the undo keys (`historyShortcut`, `createHistoryKeys`) stay in `keys.js`, inside the shell; emits nothing | container, modes, panels, editor, selection |
| `web/history-panel/` | The history panel, opened from the top bar in every mode: the changes by name, newest first, the undone ones dimmed; a click calls `editor.jumpTo`. `rows.js` is the DOM-free list | `createHistoryPanel()` → `{name: 'history', label, mount(container, editor), unmount()}`; `historyRows(entries, index)` | |
| `web/bin-panel/` | The bin panel: deleted screens with the actions that went with them; Restore calls `editor.restoreFromBin` (layout included) and says how many links were dropped. `rows.js` is the DOM-free list | `createBinPanel()` → `{name: 'bin', label, mount(container, editor), unmount()}`; `binRows(flow)`, `restoreNote(result)` | |
| `web/conditions-panel/` | The conditions panel Flow and Play share: every condition name with a true/false switch (a change is an Editor command, saved with the flow); a name no node uses is greyed with Remove. The root creates one and gives it to each mode, so the modes never import each other. `rows.js` is the DOM-free model | `createConditionsPanel()` → `mount(container, editor)` returning an unmount function; `conditionRows(flow)` | |
| `web/files/` | The File menu: new, open, save (Cmd-S), export, the flow's name with an unsaved dot (click it to rename in place); talks to `/api/flows` and the Editor only | `createFiles({editor, isMod, notify, extraItems})` → `mount(container)`, `unmount()`, `controller` (`rename(input)` → `{ok}` or `{ok: false, reason}`) | the editor, `isMod` |
| `web/settings/` | File > Settings: a dialog with Appearance (System, Light, Dark) that applies at once by setting `data-theme` on `<html>` (removed for System) and saves through `/api/settings`; `main.js` applies the stored value before the first render. Files gets its menu item from the root | `createSettings({api})` → `apply()`, `open()`; `applyTheme(appearance)` | |
| `web/library/` | Keeps the library file and the open flow's standards in step, the only page module that writes `/api/library`: reads it before the first flow is used and adopts it; after every `load` (New, Open) adopts again, in the same turn so Files' unsaved dot counts the merged state as saved, and writes the merged set when it differs from the library; after `change`, `undo`, `redo` and `jump` writes `state().standards` when it differs from what was last written. Writes run one at a time; a failed write shows through `notify` and is retried at the next event; a failed read turns writing off for the session, so the file is never overwritten. `sync.js` (`createLibrarySync`) is DOM-free, `api.js` the HTTP client | `createLibrary({editor, notify})` → `start()` (resolves once the library is read and adopted), `idle()` | the editor, `notify` |
| `web/notice/` | The one short message the page shows (bottom of the window, fades after 5 seconds); the root creates it and passes `notify` to Files, Flow and Screens, so none imports it | `createNotice()` → `notify(message)` | |
| `web/events/` | Event bus for facts between page modules. Nothing emits or listens today (the root does not create it); it stays for the first fact two modules need to share, so the first user adds the emit, the listener and a line here | `createEvents()` → `on`, `emit` | |
| `web/flow-editor/` | Flow mode: the SVG node canvas. Add (toolbar), drag, rename in place (a double press, counted by `DoublePress` from timestamps because each press redraws the SVG and Chromium then drops `dblclick`), delete, make start screen, resize any selected node by its corner handle (top-left fixed; an action stays a circle; one `resizeNode` on release; labels wrap to the node, `label.js`: `wrapLabel` returns `{lines, size}`: a too-wide word shrinks the font from 17 to 12 px before it breaks, `labelBox`, `textMeasure(text, size)` in the flow's system font), connect by dragging from an edge handle (true then false from a condition, swap from the link's menu; released on empty canvas it opens a popup of the allowed node types, `allowedTargets`, or the reason none is, and a pick is one `addLinkedNode` then the in-place name), areas (`area-gestures.js`, `area-geometry.js`: "+ Area" arms a draw, the title bar moves the area with its nodes, the corner resizes, a double press or the menu renames, Delete removes; each one Editor command on release; drawn under the links, `render.js`); pan and zoom (the wheel pans, a pinch or Cmd-wheel zooms via the injected `isZoomWheel`, Space-drag or a middle drag pans, Cmd-=, Cmd-- and Cmd-0 zoom and fit via `isMod`); several nodes and areas selected at once (`selection-set.js`: `SelectionSet`; `group.js`: the box and the moved selection; `removal.js`: `Removals`; Shift-click, a box on empty canvas, Cmd-A; a move is one `moveNodes`, a delete one `removeNodes`; the panel shows the count); selecting a screen calls `selection.select(id)`, and a single selected screen is what the modes share. bend points on links (`link-gestures.js`: `LinkGestures`: drag a line to add a point, drag a point to move it, a double press removes it; one `setLinkPoints` on release; a selected link's two end handles drag onto another node for one `reconnectLink`, a refusal shown in the notice, empty canvas changes nothing; links draw as a polyline through the points, `links.js`: `polyline`, `insertIndex`; the points of links between moved nodes move with them in the one `moveNodes`); the grid snap of dragged nodes and areas (`geometry.js`: `snapDelta`, off while Alt is held, the injected `isFree`); `snapshot.js` builds what the canvas draws; the toolbar floats over the canvas as one column of 28 px icon buttons under its grip (`icons.js`: `shapeIcon`; screen, action, condition, note, area, fit, then the switches Hide actions and Animate links with `aria-pressed`), moved by its grip and kept inside it (`chrome.js`: `clampPlace`, the place kept by the editor for the session); the switches are the controller's session `switches` (`toggleSwitch`, kept by the editor across mounts) and reach the snapshot as `hideActions` and `animate`; hotkeys (`keys.js`, DOM-free: `flowKey`, `runFlowKey`: S, A, C, N add at the view centre, H switches Hide actions, R arms an area, F fits, Delete or Backspace removes, Escape clears; ignored while typing or with a modifier; the tooltips name them; Cmd-D, tested by `isDuplicateKey`, calls `CanvasController.duplicateSelection`: one `duplicateNodes` for the selected nodes and areas, the copies selected). Link labels: a double press on a link line (`DoublePress` keyed by the link id, opened on the release by the controller's `label` drag, `NodeEdits.startLabel`) edits the label in place, one `setLinkStyle({label})`; `linkLabel` is the domain's `linkText` (stored label, else true or false on a condition exit), `linkMid` finds the line's middle, and `render.js` draws it at 13 px on a paper patch. Anchors: `geometry.js` `anchorPoints(node)` (eight points, 0 the top-left then clockwise), `nearestAnchor` (within 16 screen px) and `endPoint`; `links.js` draws an end at its `fromAnchor` or `toAnchor` when set, so it follows a moved or resized node; while a new link or a reconnect drags, the snapshot's `anchors` shows the node under the pointer's points (hollow dots, the near one filled) and the release passes the anchor to `addLink` or `reconnectLink`, one Editor command. A colour panel (`colour-panel.js`: DOM-free `colourModel(flow, selection)` gives Fill and Line for a node or area, Line for a link, `colourCommand` maps a change to `setNodeColors`, `setAreaColors` or `setLinkStyle({color})`; rows from `web/colour-field/`; `NodeEdits.setColour`, one history entry per change); `render.js` draws colours as CSS custom properties on the node, area or link group so hover and selection draw over them, and adds one arrowhead marker per link colour. Animated direction: `render.js` gives a one-way link with Animate on, while the snapshot's `animate` is on, the class `flow-link--animated` (CSS moves `stroke-dashoffset`; a solid line gets a second `line-flow` path with a lighter 6 6 dash; reduced motion stops it); both-ways and note links never move. Hide actions: `hide-actions.js` (DOM-free `shownFlow(flow, hide)` drops actions, conditions and the links touching them; `arrowLinks` turns the domain's `screenArrows(flow)` into solid one-way links with the action's name, `arrow: true`, kept out of the flow so never selectable); the snapshot draws them, the controller hits only the shown flow, starts no link and drops a hidden selection while it is on; screens, notes and areas stay selectable and movable. A Link section for a selected link (`link-properties.js`: label, direction, Flip, line, weight, Animate (`setLinkStyle({animate})`); each one `setLinkStyle` or `flipLink`, a refusal in the notice; both ways draws `marker-start`). A properties panel for any selected node (a Name field that commits on Enter or leaving it, and for an action "Sets to true when clicked": a checklist of the condition names, stored in `sets[]`) at the right, and the shared conditions panel only while nothing is selected (`showConditions`). Pure parts (`geometry.js`, `viewport.js`, `links.js`, `actions.js`, `double-press.js`, the model in `properties.js`) and a DOM-free `CanvasController` (decides which gesture a press starts) with its `NodeEdits` (`node-edits.js`: add, name, condition, checklist, link settings, swap exits, add from a dropped link) and `NodeGestures` (`node-gestures.js`: the pan, selection box, resize, link-from-handle and node-move drags, each ended in one Editor command on release); `node-shapes.js` draws what sits inside or makes an outline (a screen's header and footer bars, `bandHeight` in `label.js`, which `labelBox` takes off a screen's label room; a note's folded-corner sticky shape on `--flow-note`, its text left-aligned from an 8 px padding via `wrapNote`); a note is added and edited in a several-line box (`createEditBox` multiline: Enter adds a line, Cmd-Enter through `isMod` or leaving commits) and in the panel's Text field, a note link draws dotted with no arrowhead, and the drop popup adds Note when a dry run on a copy of the flow (`FlowGraph.addLinkedNode`) allows it; `render.js`, `chrome.js` and the properties DOM are thin DOM | `createFlowEditor({selection, conditionsPanel, isTyping, isMod, isZoomWheel, isFree, isModified, notify})` → `{name: 'flow', mount(container, editor), unmount()}` | the selection, the conditions panel, `isTyping`, `isMod`, `isZoomWheel`, `isFree`, `isModified` |
| `web/selection/` | The screen the modes share: page state, kept off the Editor. Clears itself when the screen is deleted or gone after undo; emits nothing (no module listens) | `createSelection({editor})` → `get()`, `select(id)` | the editor |
| `web/screen-editor/` | Screens mode: a screen list, the canvas at the screen's size, fitted when a screen opens, then panned and zoomed (`viewport.js`: DOM-free `fitView`, `zoomAt`, k 0.25 to 4 times fit, and `ScreenView`, the open screen's view; the wheel pans, a middle drag or a left drag with Space held pans by page pixels anywhere in the canvas area (`CanvasPointer`; Space ignored while typing, the cursor grab then grabbing), a pinch or Cmd-wheel zooms around the pointer via the shell's `isZoomWheel`, Cmd-=, Cmd-- and Cmd-0 zoom and fit; `zoom-bar.js` is the -, percent, + bar; `wheelFactor`, `panBy` and `zoomKey` come from `web/viewport/`, the one copy; it does not import `web/flow-editor/viewport.js`), a properties panel. The canvas draws the screen tree (`renderScreen`, editing on) and measures every element's box after each render into the controller (`setBoxes`, canvas units); a press selects the outermost element under the pointer below the selection's level, a double press steps one level in (two timed presses counted by the controller, no `dblclick` listener), empty canvas clears; Shift-click on the canvas or a layer row adds an element to the selection or takes it out (the panel then shows the fields they share, blank where they differ, `groupProps` and `sharedStyle` in `props-model.js`, a commit one `setElementsStyle`; Delete, Cmd-C, Cmd-D and the arrows act on every selected element outside another selected one, the arrows as one `arrowElements` from `arrowCommandAll` in `drag.js`; a drag moves the pressed element only); handles draw from the measured box of each selected element. Dragging a relative element shows an insertion line and drops it into the container under the pointer at that index (one `placeElement`); dragging an absolute one sets left and top on the 8 px grid (one `moveElements`, never a new parent); corner handles set width and height on the 8 px grid, at least 8, in px or, for an element in %, as a % of the parent's content box (`parentContent` in `hits.js`; one command on release); a split handle between two relative % siblings (`split.js`: `hitSplit`, 6 page px either side of the shared edge, `splitGesture`: whole percents, each at least 5 %, sum kept, one `resizeSplit` command on release, both values shown beside the edge; corner handles win where they overlap); the Unit field in the Size group is `setUnit`, which converts from the measured boxes; arrow keys nudge an absolute element (1, Shift 10) and move a relative one a sibling place earlier (up, left) or later (down, right). A layout section in the properties panel (`layout-panel.js`: a DOM-free `layoutModel` from the style and the domain's style table, a key the element does not own (its `own` list) greyed with the resolved value, an own key plain, so a standard's settings show greyed; the colour rows follow the same rule; groups Position, Size, Children, Item, Spacing; offsets only when absolute; with nothing selected it edits the screen root's container and padding settings; each committed field is one `setElementStyle`, an empty field clears, a refusal shows in the notice). Label, size, type (linked elements: clickable types only, link mark; Delete stays on and the panel says it also deletes the action), and for a clickable element a Leads to list (`leadsTo` in `props-model.js`: none and every other screen, a condition target greyed; a pick is one `linkElement`). The palette lists the catalogue's components in five groups (text, buttons, inputs, display, layout), dragged onto the canvas (the insertion line shows the drop place, `dropTarget`; the drop is one `addElement` or `insertPattern` with `{parentId, index}`) or clicked to add as the last child of the selection, or of the root with nothing selected; a Patterns section adds a pattern as one subtree in one entry ("Add pattern <name>"); items of multi-item components are edited as lines. Pure parts: `geometry.js` (snap, fit, corner handles, resize, nudge), `hits.js` (tree hit tests on measured boxes: `pickAt`, `stepIn`, `dropTarget` for the drop container, index and insertion line), `drag.js` (the move and resize gestures and the arrow keys' command, each one Editor command), `pointer.js` (`CanvasPointer`: the canvas press, select by level, the timed double press, the drag's gesture and its one command on release), `property-edits.js` (`PropertyEdits`: the properties panel's content, `properties` and `layout`, and each field committed as one Editor command; the controller's public methods delegate to it), `drops.js` (`PaletteDrops`: a palette piece's drop place while dragged over, and the drop or click as one Editor command), `web/wireframe/` draws the elements, `columns.js` (`createColumns`: the left column of three `se-box` boxes, screen list, Layers and palette, the right column with the properties box; the columns have no box themselves; `dock(side)` moves the Layers box between the left column's middle and the right column's foot, `mark(side)` shows the drop marker at that slot), `layers.js` (the layer tree: `layerRows` with the session's folded rows from `createLayerFolds`, `ancestorIds` to open a selection's ancestors, `dockSide` (the column under a drop point) and the heading drag that docks the box left or right, `layerDrop`, thin DOM; a row with children has a fold arrow; a click selects through the controller, the root row clears; a row drag is one `placeElement`, upper or lower third before or after, middle as last child), `props-model.js` (DOM-free `propertiesModel`: with an element selected only its sections, heading its type name, no canvas size; with the screen or nothing selected the heading "Screen", canvas size and the root's layout; every element, and several selected, show Fill, Line and Text (`COLOUR_KEYS`): a colour input and None each, one `setElementStyle` per change, the picker resting on the colour the component draws with while none is set), `panel-focus.js` (the properties panel's focus: every control has a `data-field` key, focus comes back to it after the panel is rebuilt, and Tab and Shift-Tab step through the keys in reading order inside the panel, DOM-free `nextField`, thin `createPanelFocus`), `palette.js` (groups, pattern list, drag payloads, `createFoldState` for the session's folded groups, kept by the screen editor across mounts), `thumbnail.js` (the small picture on each palette entry: a component drawn from its standard when set (resolved style, label, items, children), else the catalogue's; a pattern's catalogue tree with its pieces resolved through the standards; drawn by the wireframe renderer with flex layout; `thumbnailKey` names what a picture depends on, so the palette redraws only a picture whose standards changed), `element-commands.js` (copy, paste, duplicate, the type's standard and Leads to as Editor commands, one function the controller calls), `clipboard.js` (the session's copy as plain subtrees, `copyOf`, `pasteTarget`: Cmd-C, Cmd-V, Cmd-D through the shell's `isMod`, ignored while typing; paste and duplicate are one Editor command each), `element-menu.js` (the right-click menu on an element, on the canvas or in a layer row: a right-click selects it and opens Copy, Paste (grey with nothing copied), Duplicate, "Set as standard for <type>", "Reset to standard" (only when the element's `own` holds a key beyond the position keys) and "Reset standard for <type>" (only when one is set), each an Editor command (`setStandard`, `resetToStandard`, `clearStandard`) through `element-commands.js`, Delete at the pointer, Escape or a press elsewhere closes it; DOM-free `elementMenuItems`, thin `createElementMenu`; the items call the commands of the keys), a DOM-free `ScreenController`; `panels.js`, the palette's DOM and `index.js` are thin DOM | `createScreenEditor({selection, isTyping, isMod, isZoomWheel, notify, layersDock: {get, set}})` → `{name: 'screens', mount(container, editor), unmount()}` | the selection, `isTyping`, `isMod`, `isZoomWheel` |
| `web/colour-field/` | The colour picker row Flow and Screens share, below both editors: a colour input, an opacity field (0 to 100 %) and a None button resting on the colour the object draws with; owns `colour-field.css` (`cf-` classes) | `colourRow({stored, rest, key, onPick})`, `colourField(stored, paperHex)`, `splitColour`, `combineColour`, `rgbToHex`, `tokenHex(token)` | |
| `web/panel/` | The look of a side panel Flow, Screens, Bin, Conditions and History share, below them like `web/wireframe/`: `panel.css` only (`panel-heading`, `panel-field`, `panel-field-label`, `panel-empty`, `panel-note`), no code | none (a stylesheet linked from `index.html`) | |
| `web/viewport/` | The pan and zoom helpers Flow and Screens share, below both editors like `web/wireframe/`; each editor keeps its own `fitView`, `zoomAt` and view type | `wheelFactor(deltaY)`, `panBy(view, dx, dy)`, `zoomKey(key)` | |
| `web/wireframe/` | The wireframe renderer both the screen editor and Play draw with, and `wireframe.css` (greys from the tokens only). A screen tree as nested boxes the browser lays out with flexbox (`describeScreen`: each element's style as CSS, its parts in a `wf-parts` layer behind its children, a visual element drawn as nothing but its inline background colour, outlined with `{editing: true}`; fill, line and text colours drawn inline over the component's own look, the line colour also as `--wf-line` for its own strokes; positive and negative buttons from the `--wf-positive-*` and `--wf-negative-*` tokens until a colour is set); an optional `state` option (Play's input state by element id: checked, picked index, open, value, text); one element alone for thumbnails and the flat canvas (`describeElement`); `toDom`; the lowest page module | `renderScreen(doc, root, options)`, `describeScreen(root, {showLinkMark, editing})`, `cssOf(style)`, `renderElement(doc, element, options)`, `describeElement`, `toDom`, `RENDERERS`, `fitScale(size, avail)` (the one scale-to-fit, used by the screen editor and Play) | |
| `web/play/` | Play mode: the current screen drawn read only (the wireframe renderer), linked elements clickable, a Back control, a note for a dead end, the shared conditions panel beside it. A click follows `next()` through conditions and applies the action's `sets` through the Editor (saved with the flow); the current screen is the selection, so Flow highlights it and Screens opens it. Never changes layout or flow. Inputs respond: a toggle or checkbox flips, a radio group, tabs and dropdown pick the pressed item, a slider follows a drag, a text field takes typing; the state is a map by element id (`inputs.js`, `InputState`, kept in the session, never an Editor command, never saved) that the wireframe renderer draws through its `state` option, and a linked input changes state then follows `next()`. `session.js` (`PlaySession`, whose inputs are private: `drag`, `type`), `inputs.js`, `press.js` (`PressTracker`: a click is a pointer press and release on one element within 4 px, a slider drag excepted, because the canvas redraws and drops `click`; `playTyping`: keys ignored while `isTyping` or a shortcut key is held) and `layout.js` are DOM-free; `index.js` is thin DOM | `createPlayMode({selection, conditionsPanel, isTyping, isModified})` → `{name: 'play', mount(container, editor), unmount()}` | the selection, the conditions panel, `isTyping`, `isModified` |
| `web/main.js` | Page composition root. Creates the Editor, then `web/library/` and awaits its `start()` before any other module subscribes or reads the flow, so the first flow and Files' saved state already hold the library's standards | | |
| `electron/` | Desktop shell: single instance, one window on the server URL, the save dialog for an exported flow (`will-download`), closes the server on quit | `electron/main.js` (composition root, nothing imports it) | |
| `src/root.js` | Server composition root | `start({port, flowsDir})` → `{url, close()}`; `defaultFlowsDir(documentsDir?)` (the one place that names the `Flow Builder` folder, used by `bin/server.js` and `electron/main.js`); `FLOWBUILDER_FLOWS` overrides `flowsDir` | |

## Known hubs

Files at the 300-line line, each held by its own entry in `test/size.test.js` (a file that grows past its entry fails). The split named is the one the next change to that file makes first.

| File | Lines | Next split |
|---|---|---|
| none | | |

## Class diagram

```mermaid
classDiagram
    class Root {
        +start(port, flowsDir) Running
    }
    class Server {
        +listen(port) Running
        -writeAllowed(req) bool
    }
    class FlowFolder {
        +list() flows
        +read(name) text
        +write(name, text) flow
        -resolve(name) path
    }
    Server --> FlowFolder : uses
    Root --> FlowFolder : creates
    class SettingsStore {
        +read() settings
        +write(data) settings
    }
    Server --> SettingsStore : uses
    Root --> SettingsStore : creates
    class LibraryStore {
        +read() library
        +write(data) library
    }
    Server --> LibraryStore : uses
    Root --> LibraryStore : creates
    class Running {
        +url
        +close()
    }
    class Shell {
        +select(mode)
    }
    class Mode {
        <<interface>>
        +mount(container, editor)
        +unmount()
    }
    class FlowGraph {
        +addNode(type, props) Result
        +addLink(from, to, exit) Result
        +addLinkedNode(fromId, type, x, y, exit) Result
        +resizeNode(id, w, h, x, y) Result
        +setLinkStyle(id, style) Result
        +setLinkAnchor(id, end, anchor) Result
        +setNodeColors(id, colours) Result
        +setAreaColors(id, colours) Result
        +copyNode(id, dx, dy) Result
        +copyArea(id, dx, dy) Result
        +flipLink(id) Result
        +addArea(props) Result
        +moveArea(id, dx, dy) Result
        +removeNode(id, layout) Result
        +restore(binId) Result
        +toJSON() object
        +fromJSON(data)$ FlowGraph
    }
    class ConditionValues {
        +list(nodes) object[]
        +set(nodes, name, value) Result
        +remove(nodes, name) Result
        +sync(nodes)
    }
    FlowGraph *-- ConditionValues
    class LinkList {
        +add(id, nodes, from, to, exit) Result
        +setStyle(id, style) Result
        +setPoints(id, points) Result
        +setAnchor(id, end, anchor) Result
        +flip(id, nodes) Result
        +reconnect(id, nodes, end, nodeId) Result
        +remove(id) Result
        +touching(ids) links
        +drop(ids)
        +restore(links, nodes) dropped
        +fromJSON(list, ids)$ LinkList
    }
    FlowGraph *-- LinkList
    FlowGraph *-- Areas
    class ScreenSet {
        +sync(flow)
        +addElement(screenId, type, at) Result
        +insertPattern(screenId, patternId, at) Result (root id)
        +pasteElements(screenId, subtrees, at) Result (new ids)
        +duplicateElements(screenId, ids) Result (new ids)
        +placeElement(screenId, id, parentId, index) Result
        +setElementStyle(screenId, id, partial) Result
        +resizeElement(screenId, id, w, h) Result
        +setElementUnit(screenId, id, unit, measure) Result
        +setElementLabel(screenId, elementId, label) Result
        +setElementItems(screenId, elementId, items) Result
        +setElementType(screenId, elementId, type) Result
        +removeElement(screenId, elementId) Result
        +setStandard(type, element) Result
        +clearStandard(type) Result
        +resetToStandard(screenId, ids) Result
        +setElementAction(screenId, elementId, actionId|null) Result
        +get(screenId) resolved screen
        +layout(screenId) own screen
        +standards() object
        +toJSON() object
        -edit(screenId, elementId, change) Result
    }
    class ElementEdits {
        <<module>>
        +setStyle(e, partial, base) Result
        +checkSize(w, h) Result
        +setUnit(e, unit, measure, style) Result
        +setLabel(e, label) Result
        +setItems(e, items) Result
        +setType(e, type) Result
        +setAction(e, actionId, taken) Result
    }
    ScreenSet ..> ElementEdits : finds the element, edits through
    class Shares {
        <<module>>
        +addShares(container, joined, opts, r)
        +fillShares(container, r)
        +swapShares(container, r)
    }
    class Restyle {
        <<module>>
        +watchShares(root, targets, r) settle
    }
    ScreenSet ..> Restyle : around a standard change and a reset
    Restyle ..> Shares
    ScreenSet ..> Shares : runs inside add, paste, duplicate, place, delete and a direction change
    class Standards {
        +get(type) entry
        +list() object
        +set(type, element) Result
        +clear(type) Result
        +toJSON() object
        +fromJSON(data, types)$ Standards
    }
    ScreenSet *-- Standards
    class Resolver {
        +inherited(type) style and unit
        +base(type) style
        +style(e) style
        +unit(e) unit
        +prune(node) node
        +view(node) resolved tree
    }
    ScreenSet *-- Resolver
    class Maker {
        +seq number
        +make(type, label, items, fresh) element
        +fresh(type, label) element
        +clone(tree) element
    }
    ScreenSet *-- Maker
    Maker --> Standards : reads
    Resolver --> Standards : reads
    ScreenSet ..> FlowGraph : reads in sync
    class Editor {
        +swapExits(linkId) Result
        +duplicateNodes(ids, areaIds) Result (new ids)
        +clickAction(actionId, values) Result
        +placeElement(screenId, id, parentId, index) Result
        +setElementStyle(screenId, id, partial) Result
        +moveElements(screenId, moves) Result
        +nudgeElements(screenId, moves) Result
        +setElementRect(screenId, id, rect) Result
        +setElementsStyle(screenId, ids, style) Result
        +arrowElements(screenId, steps) Result
        +setStandard(type, element) Result
        +clearStandard(type) Result
        +resetToStandard(screenId, ids) Result
        -run(label, fn) Result
        +undo() bool
        +redo() bool
        +entries() labels
        +jumpTo(index) bool
        +state() object
        +onChanged(handler) off
        +load(json)
        +reset()
        +adoptStandards(standards) standards
        +toJSON() object
    }
    Editor --> FlowGraph : holds
    Editor --> ScreenSet : holds, syncs
    class FileController {
        +save() bool
        +newFlow() bool
        +open() bool
        +exportFlow()
        +state() name, dirty
        +onState(handler) off
    }
    FileController --> Editor : reads, loads, resets
    FileController ..> Server : HTTP /api/flows
    class LibrarySync {
        +start() promise
        +idle() promise
    }
    LibrarySync --> Editor : adoptStandards, reads standards, listens
    LibrarySync ..> Server : HTTP /api/library
    class CanvasController {
        +pointerDown(p, time, mods)
        +pointerMove(p, mods)
        +pointerUp(p)
        +wheel(p, deltaY, opts)
        +zoomStep(step)
        +fit()
        +selectAll()
        +duplicateSelection()
        +contextMenu(p) items
        +toggleSwitch(name)
        +switches hideActions, animate
        +startAdd(type)
        +startRename(id)
        +commitRename(id, text)
        +removeSelection()
        +toggleSet(actionId, name, checked)
        +setLinkStyle(id, patch)
        +flipLink(id)
        +setColour(kind, id, key, value)
        +swapExits(linkId)
        +snapshot() object
    }
    class NodeEdits {
        +startAdd(type)
        +startDrop(fromId, at)
        +pickDrop(fromId, type, at, exit)
        +startRename(id)
        +commitRename(id, text)
        +startEditCondition(id)
        +commitCondition(id, text)
        +toggleSet(actionId, name, checked)
        +setLinkStyle(id, patch)
        +startLabel(id)
        +flipLink(id)
        +swapExits(linkId)
        +setColour(kind, id, key, value)
    }
    class AreaGestures {
        +arm()
        +pressEarly(p, w, selectedId) bool
        +pressTitle(p, w, time) bool
        +move(p) bool
        +release() bool
        +preview(areas, nodes) object
    }
    class DoublePress {
        +note(id, p, time)
        +second(id, p, time) bool
        +clear()
    }
    class SelectionSet {
        +items list
        +count int
        +single item
        +ids() set
        +has(id) bool
        +set(items)
        +toggle(item)
        +clear()
        +prune(exists)
    }
    class LinkGestures {
        +pressEarly(p, w, linkId, time) bool
        +pressLine(p, w, link, time) bool
        +move(p) bool
        +release() bool
        +preview(links) object
        +draft() object
    }
    class NodeGestures {
        +drag object
        +start(drag)
        +startBox(p, w, keep)
        +move(p, free) bool
        +release(p) drag
    }
    class Removals {
        +remove(items)
        +removeNode(id)
    }
    Mode <|.. FlowEditor
    FlowEditor --> CanvasController : creates
    CanvasController --> SelectionSet : the selected nodes and areas
    CanvasController --> LinkGestures : offers it each press
    CanvasController --> Removals : deletes the selection
    CanvasController --> NodeGestures : starts drags, offers it each move and release
    NodeGestures --> Editor : moveNodes, resizeNode, addLink
    NodeGestures --> NodeEdits : startDrop on empty canvas
    LinkGestures --> Editor : setLinkPoints, reconnectLink
    Removals --> Editor : removeNodes, removeNode, removeLink
    CanvasController --> Editor : every change through it
    CanvasController --> NodeEdits : names, adds, link settings
    CanvasController --> AreaGestures : offers it each press
    CanvasController --> DoublePress : counts presses
    AreaGestures --> Editor : addArea, moveArea, resizeArea, renameArea, removeArea
    AreaGestures --> DoublePress : title double-press
    NodeEdits --> Editor : one command per edit
    class Selection {
        +get() screenId
        +select(id)
    }
    Selection --> Editor : clears when the screen is gone
    CanvasController --> Selection : selects a screen
    class ScreenController {
        +selected ids
        +selectedId id
        +select(id, toggle)
        +setBoxes(boxes)
        +overlay() handles, insertion
        +view ScreenView
        +moveElement(id, parentId, index)
        +setStyle(id, partial)
        +setUnit(id|ids, unit)
        +pointerMove(p, page)
        +pointerUp()
        +space(held)
        +key(key, mods) bool
        +selectScreen(id)
        +setLabel(id, text)
        +setType(id, type)
        +setItems(id, text)
        +setSize(preset)
        +addComponent(type, at) id
        +addPattern(patternId, at) ids
        +pointerDown(p, time, mods)
        +removeSelection()
        +command(copy|paste|duplicate|useDefault|resetDefault|linkTo, arg)
        +snapshot() object
    }
    class ElementClipboard {
        +set(subtrees)
        +get() subtrees
        +filled bool
    }
    ScreenEditor --> ElementClipboard : creates, kept for the session
    class LayerFolds {
        +folded Set
        +toggle(id)
        +open(ids)
    }
    ScreenEditor --> LayerFolds : creates, kept for the session; layerRows leaves out the descendants of folded rows
    class Columns {
        +dock(side)
        +mark(side)
        +rects()
    }
    ScreenEditor --> Columns : creates; the Layers box docks left or right, saved through the page's settings
    class ElementMenu {
        +open(x, y, items, onPick)
        +close()
    }
    ScreenEditor --> ElementMenu : right-click on the canvas or a layer row; items from elementMenuItems
    ScreenController --> ElementClipboard : reads and fills
    class ScreenView {
        +view x, y, k
        +scale
        +pan(dx, dy)
        +drag(dx, dy)
        +zoom(px, py, factor)
        +zoomCentre(factor)
        +fit()
    }
    ScreenController --> ScreenView : pan and zoom of the open screen
    class CanvasPointer {
        +down(p, time, mods)
        +move(p, page)
        +up()
        +preview(root) tree
        +insertion() line
        +forget()
    }
    class PaletteDrops {
        +over(p)
        +leave()
        +put(at, run) id
        +line
    }
    ScreenController --> CanvasPointer : the canvas press, drag and double press
    ScreenController --> PaletteDrops : palette drops and clicks
    class PropertyEdits {
        +properties()
        +layout()
        +setStyle(id, partial)
        +setUnit(id, unit)
        +setLabel(id, text)
        +setType(id, type)
        +setItems(id, text)
        +setSize(value)
    }
    ScreenController --> PropertyEdits : the properties panel's content and each field's edit
    CanvasPointer ..> Gesture : starts one per drag
    Mode <|.. ScreenEditor
    ScreenEditor --> ScreenController : creates
    ScreenController --> Editor : every change through it
    class Gesture {
        +update(p, dx, dy)
        +style() object
        +insertion() line
        +command() array
    }
    ScreenController ..> Gesture : drag.js, the arrow keys' command
    ScreenController --> Selection : opens the selected screen
    class HistoryPanel {
        +mount(container, editor)
        +unmount()
    }
    class BinPanel {
        +mount(container, editor)
        +unmount()
    }
    HistoryPanel --> Editor : entries, jumpTo
    BinPanel --> Editor : restoreFromBin
    Shell --> HistoryPanel : opens from the top bar
    Shell --> BinPanel : opens from the top bar
    Shell --> Editor : undo and redo keys
    class ConditionsPanel {
        +mount(container, editor) unmount
    }
    ConditionsPanel --> Editor : setCondition, removeCondition
    FlowEditor --> ConditionsPanel : shows, given by the root
    CanvasController --> Editor : setActionSets via toggleSet
    class InputState {
        +press(element, hit) bool
        +drag(id, fraction)
        +type(key) bool
        +map() object
    }
    PlaySession --> InputState : owns
    class PressTracker {
        +down(id, point, slider)
        +up(id, point) bool
    }
    PlayMode --> PressTracker : detects clicks
    class PlaySession {
        +start()
        +click(elementId, hit) result
        +drag(id, fraction)
        +type(key) bool
        +back() bool
        +snapshot() object
        +onModelChanged()
    }
    Mode <|.. PlayMode
    PlayMode --> PlaySession : creates
    PlaySession --> Editor : reads state, sets condition values
    PlaySession --> Selection : current screen is the selection
    PlayMode --> ConditionsPanel : shows, given by the root
    PlayMode --> Wireframe : draws screens
    ScreenEditor --> Wireframe : draws elements
    class Wireframe {
        +renderElement(doc, element, options)
        +describeElement(element, options) shape
    }
    class Events {
        +on(name, handler)
        +emit(name, data)
    }
    WebMain --> Shell : creates
    WebMain --> Mode : creates flow editor, screens, play
    WebMain --> HistoryPanel : creates, gives to the shell
    WebMain --> BinPanel : creates, gives to the shell
    WebMain --> ConditionsPanel : creates, gives to the flow editor and play
    WebMain --> Selection : creates, passes to the shell and each mode
    WebMain --> Editor : creates
    WebMain --> FileController : creates via createFiles
    WebMain --> LibrarySync : creates via createLibrary, started before the other modules
    Shell --> Mode : mounts one
    class ElectronMain {
        -openWindow(url)
    }
    ElectronMain --> Root : start(port 0)
    Root --> Server : creates
    Server --> Running : returns
```

## Departures

| Where | What | Why | Until |
|---|---|---|---|

## Desktop shell

`electron/main.js` asks `src/root.js` to start the server (port 0, the flows folder from `app.getPath('documents')`), opens one window on its URL, and closes the server when the app quits. The window runs with `contextIsolation`, `sandbox` on and `nodeIntegration` off, and has no preload: the page talks to the server over HTTP exactly as in a browser. An exported flow is a download from the page; a `will-download` handler on the window's session gives it the system save dialog, in Documents, with a `.json` filter. Navigation away from the server's origin is refused (a URL that does not parse too), and an http or https link to another site opens in the system browser. Every permission request from the page (camera, location, notifications) is denied.

## Design hooks

| Hook | Why the later iteration needs it |
|---|---|
| The flow file names every screen, element, action, condition and link by id and plain name, with element types from one fixed list | The later export turns it into a framework Claude maps onto each project's UI Toolkit components |
