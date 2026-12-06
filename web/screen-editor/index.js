// Screens mode: the screen list, the canvas at the screen's size scaled to fit, and the properties panel.
// Wires the controller to the page; `renderElement` and `describeElement` are exported for Play to draw the same screens.
import { ScreenController } from './controller.js';
import { createScreenList, createProperties, createNotice } from './panels.js';
import { renderElement } from './render.js';
import { handlePoints } from './geometry.js';
import { createPalette, DRAG_TYPE, parsePayload } from './palette.js';

export { renderElement, describeElement } from './render.js';

export function createScreenEditor({ selection }) {
  let teardown = null;

  return {
    name: 'screens',
    mount(container, editor) {
      const root = document.createElement('div');
      root.className = 'screen-editor';
      const side = document.createElement('aside');
      side.className = 'se-side';
      const stage = document.createElement('div');
      stage.className = 'se-stage';
      const wrap = document.createElement('div');
      wrap.className = 'se-canvas-wrap';
      const sizer = document.createElement('div');
      sizer.className = 'se-sizer';
      const canvas = document.createElement('div');
      canvas.className = 'se-canvas';
      const aside = document.createElement('aside');
      aside.className = 'se-side se-right';
      sizer.append(canvas);
      wrap.append(sizer);
      stage.append(wrap);
      root.append(side, stage, aside);
      container.append(root);

      const notify = createNotice(stage);
      const getSize = () => { const r = wrap.getBoundingClientRect(); return { w: Math.max(r.width - 32, 1), h: Math.max(r.height - 32, 1) }; };
      const controller = new ScreenController({ editor, selection, getSize, ui: { changed: () => draw(), notify } });
      const list = createScreenList(side, { onPick: (id) => controller.selectScreen(id) });
      createPalette(side, { onAddComponent: (type) => controller.addComponent(type), onAddPattern: (id) => controller.addPattern(id) });
      const props = createProperties(aside, {
        onSize: (v) => controller.setSize(v),
        onLabel: (id, text) => controller.setLabel(id, text),
        onType: (id, type) => controller.setType(id, type),
        onItems: (id, text) => controller.setItems(id, text),
        onDelete: () => controller.removeSelection(),
      });

      function draw() {
        const snap = controller.snapshot();
        list.update(snap);
        if (!snap.dragging) props.update(snap);
        if (!snap.size) { canvas.replaceChildren(); sizer.style.width = sizer.style.height = '0px'; return; }
        const k = snap.scale;
        sizer.style.width = `${snap.size.w * k}px`;
        sizer.style.height = `${snap.size.h * k}px`;
        canvas.style.width = `${snap.size.w}px`;
        canvas.style.height = `${snap.size.h}px`;
        canvas.style.transform = `scale(${k})`;
        const nodes = snap.elements.map((e) => {
          const node = renderElement(document, e, { showLinkMark: true });
          if (snap.selected.includes(e.id)) node.classList.add('selected');
          return node;
        });
        if (snap.handles) {
          for (const h of handlePoints(snap.handles)) {
            const grip = document.createElement('div');
            grip.className = 'se-handle';
            grip.style.left = `${h.x}px`;
            grip.style.top = `${h.y}px`;
            grip.style.setProperty('--k', String(1 / k));
            nodes.push(grip);
          }
        }
        canvas.replaceChildren(...nodes);
      }

      const point = (e) => {
        const r = canvas.getBoundingClientRect();
        const k = controller.scale;
        return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
      };
      const on = (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn); };
      const offs = [
        on(canvas, 'pointerdown', (e) => {
          if (e.button !== 0) return;
          canvas.setPointerCapture(e.pointerId);
          controller.pointerDown(point(e));
        }),
        on(canvas, 'pointermove', (e) => controller.pointerMove(point(e))),
        on(canvas, 'pointerup', () => controller.pointerUp()),
        on(canvas, 'dblclick', (e) => controller.doubleClick(point(e))),
        on(canvas, 'pointercancel', () => controller.pointerUp()),
        on(canvas, 'dragover', (e) => { if (e.dataTransfer?.types.includes(DRAG_TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }),
        on(canvas, 'drop', (e) => {
          const piece = parsePayload(e.dataTransfer?.getData(DRAG_TYPE));
          if (!piece) return;
          e.preventDefault();
          if (piece.kind === 'component') controller.addComponent(piece.id, point(e));
          else controller.addPattern(piece.id, point(e));
        }),
        on(window, 'resize', draw),
        on(document, 'keydown', (e) => {
          if (/^(input|textarea|select)$/i.test(e.target?.tagName ?? '') || document.querySelector('dialog[open]')) return;
          if (controller.key(e.key, { shift: e.shiftKey })) e.preventDefault();
        }),
      ];
      const unsubscribe = editor.onChanged(() => controller.onModelChanged());

      draw();
      requestAnimationFrame(draw); // the pane has its size once laid out

      teardown = () => {
        unsubscribe();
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
