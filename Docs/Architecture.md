# Architecture

Flow Builder is built from modules wired in one composition root. The general rules are in `Docs/Standard/Core/03-Design.md`; this file holds this project's instance of them. Planned in EPIC-002; the build tasks fill the Modules list and the class diagram.

## Layers

| Tier | Modules | May reference | Never references |
|---|---|---|---|
| Domain | `src/domain/` (`flow`, `screens`, `history`), also loaded by the page | lower domain modules only; no `node:` built-ins, no DOM | the store, the server, `web/` |
| Adapters | `src/store/` (flow files) | the domain, `node:fs`, `node:path`, `node:os` | the server, `web/` |
| Interface | `src/server/`, `web/` (shell, flow editor, screen editor, play) | the domain's facades; `web/` talks to the server over HTTP only | the store, each other's internals |
| Desktop shell | `electron/` (window, app life, save dialog) | `src/root.js` and the `electron` package; `web/` only as the URL it loads | the domain, the store and the server directly |
| Composition root | `src/root.js`, `bin/server.js`, `electron/main.js`, `web/main.js` | everything | |

Module order, low to high: flow → screens → history → store → server, web → root → electron.

Only `electron/` may import the `electron` package. `src/` and `web/` import no package at all, so the server runs the same under `npm start`, under the tests and inside the app.

The domain is plain ES modules with no Node or browser APIs, so the server serves `src/domain/` to the page and both run the same rules.

## How the boundaries are enforced

`test/boundaries.test.js` reads every `import` in `src/`, `bin/` and `web/` and fails when a module imports a tier it may not, per the table above. `test/tokens.test.js` fails on a literal colour in `web/` outside the token blocks.

## Modules

Filled by the build tasks: one line per module, its job, its public surface, what the root gives it.

| Module | Job | Public surface | Given by the root |
|---|---|---|---|
| `src/domain/flow/` | The flow graph, and `checkFlowFileName` (the pure first check of a flow file name) (screen, action and condition nodes, links), the link rules, the bin, condition values, JSON round trip | `FlowGraph`: `addNode`, `renameNode`, `moveNode`, `addLink`, `removeLink`, `removeNode(id, layout)`, `restore(binId)`, `setStartScreen`, `setNodeCondition`, `setActionSets`, `setCondition`, queries returning copies, `toJSON()`, `FlowGraph.fromJSON(data)`; a refused change returns `{ok: false, reason}` | |
| `src/domain/screens/` | One screen per screen node, kept in step with the flow by `sync(flow)`; the component and pattern catalogues and the canvas sizes | `ScreenSet`: `sync(flow)`, `get`, `ids`, `put`, `setSize`, `addElement`, `insertPattern`, `moveElement`, `resizeElement`, `setElementLabel`, `setElementItems`, `setElementType`, `removeElement`, `toJSON()`, `ScreenSet.fromJSON(data)`; `COMPONENTS`, `PATTERNS`, `SIZE_PRESETS`, `CLICKABLE_TYPES`; a refused change returns `{ok: false, reason}` | |
| `src/domain/history/` | The editor facade: holds the flow and screens, applies every change as a named command, syncs the screens, records session-only undo history (200 entries) | `Editor`: commands (`addNode`, `renameNode`, `moveNode`, `addLink`, `removeLink`, `removeNode`, `restoreFromBin`, `setStartScreen`, `setNodeCondition`, `setActionSets`, `setCondition`, `setCanvasSize`, `addElement`, `insertPattern`, `moveElement`, `resizeElement`, `setElementLabel`, `setElementItems`, `setElementType`, `removeElement`), `run(label, fn)`, `undo`, `redo`, `entries()`, `jumpTo(i)`, `index`, `canUndo`, `canRedo`, `state()`, `onChanged(handler)`, `load(json)`, `reset()`, `toJSON()` | |
| `src/store/` | Flow files in the flows folder (created on first save): list, read, write; resolves every path and refuses anything outside the folder | `FlowFolder(dir)`: `list()`, `read(name)`, `write(name, text)`; throws `FlowFileError` with `code` `bad-name`, `outside` or `not-found` | the folder |
| `src/server/` | Serves `web/` at `/` and the domain at `/domain/` on 127.0.0.1; the flow files API `GET /api/flows`, `GET` and `PUT /api/flows/<name>`; refuses writes with a foreign Host or Origin | `createServer({webDir, domainDir, flows})` returning `listen(port)` → `{url, close()}` | web, domain, the `FlowFolder` |
| `web/shell/` | Top bar (a slot for the File menu, Flow, Screens, Play), mode switching, `isMod` shortcut helper | `createShell({container, modes, editor, events})` → `select(name)`, `fileSlot`; `isMod(event)` (from `keys.js`); emits `mode-changed {mode, screenId}` | container, modes, editor, events |
| `web/files/` | The File menu: new, open, save (Cmd-S), export, the flow's name with an unsaved dot; talks to `/api/flows` and the Editor only | `createFiles({editor, isMod})` → `mount(container)`, `unmount()`, `controller` | the editor, `isMod` |
| `web/events/` | Event bus carrying facts between page modules | `createEvents()` → `on`, `emit` | |
| `web/flow-editor/` | Flow mode: the SVG node canvas. Add (toolbar), drag, rename in place, delete, make start screen, connect by dragging from an edge handle (true then false from a condition, swap from the link's menu), pan and zoom; selecting a screen sets `editor.selectedScreenId`. Pure parts (`geometry.js`, `viewport.js`, `links.js`, `actions.js`) and a DOM-free `CanvasController`; `render.js` and `chrome.js` are thin DOM | `createFlowEditor()` → `{name: 'flow', mount(container, editor), unmount()}` | |
| `web/screens/`, `web/play/` | The other two modes, placeholders until built | `createScreensMode()` etc. → `{name, mount(container, editor), unmount()}` | |
| `web/main.js` | Page composition root | | |
| `electron/` | Desktop shell: single instance, one window on the server URL, the save dialog for an exported flow (`will-download`), closes the server on quit | `electron/main.js` (composition root, nothing imports it) | |
| `src/root.js` | Server composition root | `start({port, flowsDir})` → `{url, close()}`; `FLOWBUILDER_FLOWS` overrides `flowsDir` | |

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
        +removeNode(id, layout) Result
        +restore(binId) Result
        +toJSON() object
        +fromJSON(data)$ FlowGraph
    }
    class ScreenSet {
        +sync(flow)
        +addElement(screenId, type, props) Result
        +insertPattern(screenId, patternId, x, y) Result
        +setElementType(screenId, elementId, type) Result
        +removeElement(screenId, elementId) Result
        +toJSON() object
    }
    ScreenSet ..> FlowGraph : reads in sync
    class Editor {
        +run(label, fn) Result
        +undo() bool
        +redo() bool
        +entries() labels
        +jumpTo(index) bool
        +state() object
        +onChanged(handler) off
        +load(json)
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
    }
    FileController --> Editor : reads, loads, resets
    FileController ..> Server : HTTP /api/flows
    class CanvasController {
        +pointerDown(p)
        +pointerMove(p)
        +pointerUp()
        +wheel(p, deltaY)
        +startAdd(type)
        +startRename(id)
        +removeSelection()
        +swapExits(linkId)
        +snapshot() object
    }
    Mode <|.. FlowEditor
    FlowEditor --> CanvasController : creates
    CanvasController --> Editor : every change through it
    class Events {
        +on(name, handler)
        +emit(name, data)
    }
    WebMain --> Shell : creates
    WebMain --> Events : creates
    WebMain --> Mode : creates flow editor, screens, play
    WebMain --> Editor : creates
    WebMain --> FileController : creates via createFiles
    Shell --> Mode : mounts one
    Shell --> Events : emits mode-changed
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

`electron/main.js` asks `src/root.js` to start the server (port 0, the flows folder from `app.getPath('documents')`), opens one window on its URL, and closes the server when the app quits. The window runs with `contextIsolation`, `sandbox` on and `nodeIntegration` off, and has no preload: the page talks to the server over HTTP exactly as in a browser. An exported flow is a download from the page; a `will-download` handler on the window's session gives it the system save dialog, in Documents, with a `.json` filter. Navigation away from the server's origin is refused, and links to other sites open in the system browser.

## Design hooks

| Hook | Why the later iteration needs it |
|---|---|
| The flow file names every screen, element, action, condition and link by id and plain name, with element types from one fixed list | The later export turns it into a framework Claude maps onto each project's UI Toolkit components |
