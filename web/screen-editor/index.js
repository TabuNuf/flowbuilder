// Screens mode: the screen list, the canvas at the screen's size scaled to fit, and the properties panel.
// Wires the controller to the page; the tree is drawn by the wireframe module, which Play uses too, then measured.
import { ScreenController } from './controller.js';
import { createScreenList, createProperties } from './panels.js';
import { renderScreen } from '../wireframe/index.js';
import { handlePoints } from './geometry.js';
import { createColumns } from './columns.js';
import { createLayers, createLayerFolds } from './layers.js';
import { createElementMenu, elementMenuItems } from './element-menu.js';
import { wheelFactor, zoomKey } from '../viewport/index.js';
import { createZoomBar } from './zoom-bar.js';
import { createClipboard } from './clipboard.js';
import { createPalette, createFoldState, DRAG_TYPE, parsePayload } from './palette.js';

export function createScreenEditor({ selection, isTyping, isMod, isZoomWheel, notify, layersDock = { get: () => 'left', set() {} } }) {
  let teardown = null;
  const clipboard = createClipboard(); // the copy lasts for the session, across screens and mounts
  const fold = createFoldState(); // palette folds last for the session, across mounts
  const layerFolds = createLayerFolds(); // so do the folded layer rows

  return {
    name: 'screens',
    mount(container, editor) {
      const root = document.createElement('div');
      root.className = 'screen-editor';
      const cols = createColumns(document, { dock: layersDock.get() });
      const stage = document.createElement('div');
      stage.className = 'se-stage';
      const wrap = document.createElement('div');
      wrap.className = 'se-canvas-wrap';
      const canvas = document.createElement('div');
      canvas.className = 'se-canvas';
      wrap.append(canvas);
      stage.append(wrap);
      root.append(cols.left, stage, cols.right);
      container.append(root);

      const getSize = () => ({ w: Math.max(wrap.clientWidth - 32, 1), h: Math.max(wrap.clientHeight - 32, 1) }); // inside the border, less the padding
      const controller = new ScreenController({ editor, selection, getSize, clipboard, ui: { changed: () => draw(), notify } });
      const menu = createElementMenu(document);
      // A right-click selects the element, then offers the same commands as the keys.
      const openMenu = (id, e) => {
        controller.select(id);
        if (controller.selectedId !== id) return;
        const p = controller.properties();
        const items = elementMenuItems({ canPaste: clipboard.filled, typeName: p?.typeName, hasStandard: Object.hasOwn(editor.state().standards ?? {}, p?.type), own: p?.own });
        menu.open(e.clientX, e.clientY, items, (pick) => (pick === 'delete' ? controller.removeSelection() : controller.command(pick)));
      };
      const dockLayers = (side) => { cols.dock(side); layersDock.set(side); };
      const list = createScreenList(cols.list, { onPick: (id) => controller.selectScreen(id) });
      const layers = createLayers(cols.layers, { onSelect: (id, mods) => controller.select(id, mods), onMove: (id, parentId, index) => controller.moveElement(id, parentId, index), onContext: openMenu, fold: layerFolds, dock: { rects: cols.rects, mark: cols.mark, commit: dockLayers } });
      const palette = createPalette(cols.palette, { onAddComponent: (type) => controller.addComponent(type), onAddPattern: (id) => controller.addPattern(id), fold, standards: () => editor.state().standards });
      const zoomBar = createZoomBar(stage, { onZoom: (f) => { controller.view.zoomCentre(f); draw(); }, onFit: () => { controller.view.fit(); draw(); } });
      const props = createProperties(cols.props, {
        onSize: (v) => controller.setSize(v),
        onLabel: (id, text) => controller.setLabel(id, text),
        onType: (id, type) => controller.setType(id, type),
        onItems: (id, text) => controller.setItems(id, text),
        onStyle: (id, partial) => controller.setStyle(id, partial),
        onUnit: (id, unit) => controller.setUnit(id, unit),
        onLeads: (id, targetId) => controller.command('linkTo', { id, targetId }),
        onDelete: () => controller.removeSelection(),
      });

      function draw() {
        const snap = controller.snapshot();
        palette.update(); // redraws only a picture whose standards changed, so also after a library adopt
        wrap.dataset.cursor = snap.cursor ?? '';
        list.update(snap);
        layers.update(snap);
        if (!snap.size) { props.update(snap); canvas.replaceChildren(); return; }
        const k = snap.scale;
        canvas.style.width = `${snap.size.w}px`;
        canvas.style.height = `${snap.size.h}px`;
        canvas.style.transform = `translate(${snap.zoom.x}px, ${snap.zoom.y}px) scale(${k})`;
        zoomBar.update(snap.zoom.percent);
        const tree = renderScreen(document, snap.root, { showLinkMark: true, editing: true });
        canvas.replaceChildren(tree);
        for (const id of snap.selected) canvas.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('selected');
        controller.setBoxes(measure(k));
        if (!snap.dragging) props.update({ ...snap, props: controller.properties(), layout: controller.layout() }); // after measuring: it shows the box
        const over = controller.overlay();
        for (const box of over.handles) {
          for (const h of handlePoints(box)) {
            const grip = document.createElement('div');
            grip.className = 'se-handle';
            grip.style.left = `${h.x}px`;
            grip.style.top = `${h.y}px`;
            grip.style.setProperty('--k', String(1 / k));
            canvas.append(grip);
          }
        }
        if (over.split) {
          const label = document.createElement('div');
          label.className = 'se-split-label';
          Object.assign(label.style, { left: `${over.split.x}px`, top: `${over.split.y}px` });
          label.style.setProperty('--k', String(1 / k));
          label.textContent = over.split.text;
          canvas.append(label);
        }
        if (over.insertion) {
          // A line of a few page pixels whatever the scale, centred on the drop place.
          const { x, y, w, h } = over.insertion;
          const t = 3 / k;
          const line = document.createElement('div');
          line.className = 'se-insert';
          Object.assign(line.style, { left: `${x - (w ? 0 : t / 2)}px`, top: `${y - (h ? 0 : t / 2)}px`, width: `${w || t}px`, height: `${h || t}px` });
          canvas.append(line);
        }
      }

      // Every element's laid-out box, relative to the canvas, in canvas units (the canvas is scaled by k).
      function measure(k) {
        const origin = canvas.getBoundingClientRect();
        const boxes = {};
        for (const node of canvas.querySelectorAll('[data-id]')) {
          const r = node.getBoundingClientRect();
          boxes[node.dataset.id] = { x: (r.left - origin.left) / k, y: (r.top - origin.top) / k, w: r.width / k, h: r.height / k };
        }
        return boxes;
      }

      const point = (e) => {
        const r = canvas.getBoundingClientRect();
        const k = controller.scale;
        return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
      };
      const on = (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn); };
      const offs = [
        // The whole canvas area takes the press, so a pan starts beside the screen too; a plain press there does nothing.
        on(wrap, 'pointerdown', (e) => {
          if (e.button !== 0 && e.button !== 1) return;
          if (e.button === 1) e.preventDefault(); // no autoscroll
          wrap.setPointerCapture(e.pointerId);
          controller.pointerDown(point(e), e.timeStamp, { button: e.button, page: { x: e.clientX, y: e.clientY }, beside: !canvas.contains(e.target), shift: e.shiftKey });
        }),
        on(canvas, 'contextmenu', (e) => {
          const id = e.target.closest?.('[data-id]')?.dataset.id;
          e.preventDefault();
          if (id && id !== 'root') openMenu(id, e);
        }),
        on(wrap, 'pointermove', (e) => controller.pointerMove(point(e), { x: e.clientX, y: e.clientY })),
        on(wrap, 'pointerup', () => controller.pointerUp()),
        on(wrap, 'pointercancel', () => controller.pointerUp()),
        on(canvas, 'dragover', (e) => {
          if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          controller.dragOver(point(e));
        }),
        on(canvas, 'dragleave', (e) => { if (!canvas.contains(e.relatedTarget)) controller.dragLeave(); }),
        on(canvas, 'drop', (e) => {
          const piece = parsePayload(e.dataTransfer?.getData(DRAG_TYPE));
          if (!piece) return;
          e.preventDefault();
          if (piece.kind === 'component') controller.addComponent(piece.id, point(e));
          else controller.addPattern(piece.id, point(e));
        }),
        on(wrap, 'wheel', (e) => {
          e.preventDefault();
          // Pinch and Cmd-wheel zoom around the pointer; a plain wheel or two-finger scroll pans.
          if (isZoomWheel(e)) { const r = wrap.getBoundingClientRect(); controller.view.zoom(e.clientX - r.left, e.clientY - r.top, wheelFactor(e.deltaY)); }
          else controller.view.pan(e.deltaX, e.deltaY);
          draw();
        }),
        on(window, 'resize', draw),
        on(document, 'keyup', (e) => { if (e.key === ' ') controller.space(false); }),
        on(window, 'blur', () => controller.space(false)),
        on(document, 'keydown', (e) => {
          if (isTyping(e)) return;
          if (e.key === ' ') { e.preventDefault(); controller.space(true); return; }
          const zoom = isMod(e) && !e.altKey ? zoomKey(e.key) : null;
          if (zoom) { if (zoom === 'fit') controller.view.fit(); else controller.view.zoomCentre(zoom); draw(); e.preventDefault(); return; }
          const name = isMod(e) && !e.altKey ? { c: 'copy', v: 'paste', d: 'duplicate' }[e.key.toLowerCase()] : null;
          if (name) { controller.command(name); e.preventDefault(); return; }
          if (controller.key(e.key, { shift: e.shiftKey })) e.preventDefault();
        }),
      ];
      const unsubscribe = editor.onChanged(() => controller.onModelChanged());

      draw();
      requestAnimationFrame(draw); // the pane has its size once laid out

      teardown = () => {
        unsubscribe();
        menu.close();
        for (const off of offs) off();
        root.remove();
      };
    },
    unmount() {
      teardown?.();
      teardown = null;
    },
  };
}
