// The layer tree: every element of the open screen as an indented row, to select it or to drag it elsewhere in the tree.
// The row model and the drop rule are plain functions for tests; createLayers is the thin DOM over them.
import { COMPONENTS, ROOT_ID } from '/domain/screens/index.js';

export const LAYER_DRAG_TYPE = 'application/x-flowbuilder-layer';

// One row per element, the screen root first (depth 0), then each element under its parent. `position` is the mark:
// 'absolute' or 'relative'. `selected` is an id or a list of ids; the root row is selected while nothing else is.
// `folded` is a set of ids whose descendants are left out; each row says whether it has children and is folded.
export function layerRows(root, selected = null, folded = new Set()) {
  if (!root) return [];
  const chosen = new Set([selected ?? []].flat());
  const rows = [{ id: ROOT_ID, label: 'Screen', type: null, depth: 0, position: null, selected: chosen.size === 0, hasChildren: false, folded: false }];
  const walk = (node, depth) => {
    for (const child of node.children ?? []) {
      rows.push({
        id: child.id,
        label: child.label || COMPONENTS[child.type]?.name || child.type,
        type: child.type,
        depth,
        position: child.style?.position === 'absolute' ? 'absolute' : 'relative',
        selected: chosen.has(child.id),
        hasChildren: (child.children?.length ?? 0) > 0,
        folded: folded.has(child.id) && (child.children?.length ?? 0) > 0,
      });
      if (!folded.has(child.id)) walk(child, depth + 1);
    }
  };
  walk(root, 1);
  return rows;
}

// The ids above an element, root excluded, outermost first; [] when it is not in the tree.
export function ancestorIds(root, id) {
  const path = [];
  const find = (node) => {
    for (const child of node.children ?? []) {
      if (child.id === id) return true;
      path.push(child.id);
      if (find(child)) return true;
      path.pop();
    }
    return false;
  };
  return root && find(root) ? path : [];
}

// The session's folded layer rows, like the palette's fold state: kept by the screen editor across screens and mounts.
export function createLayerFolds() {
  const folded = new Set();
  return {
    folded,
    toggle(id) { if (!folded.delete(id)) folded.add(id); },
    open(ids) { for (const id of ids) folded.delete(id); },
  };
}

// Where a row drag lands: dropped on the upper third of a row it goes before it, on the lower third after it, in the
// middle it becomes the row's last child. `fraction` is the pointer's place down the row, 0 to 1. The index is the final
// position among the new siblings (placeElement's). The root row only takes children. null when there is no such row.
export function layerDrop(root, rowId, fraction, draggedId) {
  if (!root) return null;
  if (rowId === ROOT_ID) return { parentId: ROOT_ID, index: root.children.filter((c) => c.id !== draggedId).length };
  const found = locate(root, rowId);
  if (!found) return null;
  if (fraction >= 1 / 3 && fraction <= 2 / 3) {
    return { parentId: rowId, index: found.node.children.filter((c) => c.id !== draggedId).length };
  }
  const siblings = found.parent.children.filter((c) => c.id !== draggedId);
  return { parentId: found.parent.id, index: siblings.findIndex((c) => c.id === rowId) + (fraction > 2 / 3 ? 1 : 0) };
}

// The column a point is over: 'left', 'right', or null anywhere else. `rects` are {x, y, w, h} for each column.
export function dockSide(point, rects) {
  const inside = (r) => r && point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h;
  if (inside(rects.left)) return 'left';
  if (inside(rects.right)) return 'right';
  return null;
}

function locate(node, id, parent = null) {
  if (node.id === id) return parent ? { node, parent } : null;
  for (const child of node.children ?? []) {
    const hit = locate(child, id, node);
    if (hit) return hit;
  }
  return null;
}

// Thin DOM. onSelect(id | null, {toggle}) for a click (the root row passes null; Shift toggles); onMove(id, parentId, index) for a row drag;
// onContext(id, event) for a right-click on an element's row (not the root's).
export function createLayers(host, { onSelect, onMove, onContext, fold = createLayerFolds(), dock = null }) {
  const list = document.createElement('ul');
  list.className = 'se-layers';
  const heading = document.createElement('h3');
  heading.className = 'panel-heading';
  heading.textContent = 'Layers';
  host.append(heading, list);
  // Dragging the heading shows where the box would dock; releasing over a column docks it there, elsewhere leaves it.
  if (dock) {
    heading.classList.add('se-dockable');
    let held = false;
    const side = (e) => dockSide({ x: e.clientX, y: e.clientY }, dock.rects());
    heading.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      held = true;
      heading.setPointerCapture?.(e.pointerId);
    });
    heading.addEventListener('pointermove', (e) => { if (held) dock.mark(side(e)); });
    heading.addEventListener('pointerup', (e) => {
      if (!held) return;
      held = false;
      const to = side(e);
      dock.mark(null);
      if (to) dock.commit(to);
    });
    heading.addEventListener('pointercancel', () => { held = false; dock.mark(null); });
  }
  let last = '';
  let model = { root: null };
  let dragged = null;
  let seen = null; // the selection last drawn, to open the ancestors only when it changes

  const clearMarks = () => { for (const li of list.querySelectorAll('[data-drop]')) delete li.dataset.drop; };
  const zone = (e, li) => {
    const r = li.getBoundingClientRect();
    return r.height ? (e.clientY - r.top) / r.height : 0.5;
  };

  const api = {
    update({ root, selected }) {
      model = { root, state: { root, selected } };
      const ids = [selected ?? []].flat();
      const now = ids.join(',');
      if (now !== seen) {
        seen = now;
        for (const id of ids) fold.open(ancestorIds(root, id));
      }
      const rows = layerRows(root, selected, fold.folded);
      const key = JSON.stringify(rows);
      if (key === last) return;
      last = key;
      list.replaceChildren(...rows.map((row) => {
        const li = document.createElement('li');
        li.className = 'se-layer';
        li.dataset.id = row.id;
        li.style.setProperty('--depth', String(row.depth));
        li.setAttribute('aria-selected', String(row.selected));
        li.draggable = row.id !== ROOT_ID;
        const arrow = document.createElement('span');
        arrow.className = 'se-layer-arrow';
        if (row.hasChildren) {
          arrow.dataset.folded = String(row.folded);
          arrow.addEventListener('click', (e) => {
            e.stopPropagation(); // folds without selecting
            fold.toggle(row.id);
            last = '';
            api.update(model.state);
          });
        }
        const name = document.createElement('span');
        name.className = 'se-layer-name';
        name.textContent = row.label;
        li.append(arrow, name);
        if (row.position) {
          const mark = document.createElement('span');
          mark.className = `se-layer-mark ${row.position}`;
          mark.textContent = row.position === 'absolute' ? 'abs' : 'rel';
          li.append(mark);
        }
        li.addEventListener('click', (e) => onSelect(row.id === ROOT_ID ? null : row.id, { toggle: e.shiftKey && row.id !== ROOT_ID }));
        li.addEventListener('contextmenu', (e) => { if (row.id === ROOT_ID) return; e.preventDefault(); onContext?.(row.id, e); });
        li.addEventListener('dragstart', (e) => {
          dragged = row.id;
          e.dataTransfer.setData(LAYER_DRAG_TYPE, row.id);
          e.dataTransfer.effectAllowed = 'move';
        });
        li.addEventListener('dragend', () => { dragged = null; clearMarks(); });
        li.addEventListener('dragover', (e) => {
          if (!dragged || !layerDrop(model.root, row.id, zone(e, li), dragged)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          clearMarks();
          const f = zone(e, li);
          li.dataset.drop = row.id === ROOT_ID || (f >= 1 / 3 && f <= 2 / 3) ? 'inside' : f < 1 / 3 ? 'before' : 'after';
        });
        li.addEventListener('dragleave', () => { delete li.dataset.drop; });
        li.addEventListener('drop', (e) => {
          const to = dragged && layerDrop(model.root, row.id, zone(e, li), dragged);
          clearMarks();
          if (!to) return;
          e.preventDefault();
          onMove(dragged, to.parentId, to.index);
        });
        return li;
      }));
    },
  };
  return api;
}
