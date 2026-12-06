// Flow mode: the node canvas. Wires the controller to the page: pointer events in, SVG out.
import { CanvasController } from './controller.js';
import { createCanvas } from './render.js';
import { createToolbar, createEditBox, createContextMenu, createDropMenu, createNotice } from './chrome.js';
import { nodeProperties, createNodeProperties } from './properties.js';
import { linkProperties, createLinkProperties } from './link-properties.js';

// `conditionsPanel` is the root's shared conditions panel, drawn at the right of the canvas.
export function createFlowEditor({ selection, conditionsPanel, isTyping }) {
  let savedView = null; // the view survives a trip to another mode
  let teardown = null;

  return {
    name: 'flow',
    mount(container, editor) {
      const root = document.createElement('div');
      root.className = 'flow-editor';
      const body = document.createElement('div');
      body.className = 'flow-body';
      const side = document.createElement('aside');
      side.className = 'flow-side';
      const wrap = document.createElement('div');
      wrap.className = 'flow-canvas-wrap';
      const canvas = createCanvas();
      const edit = createEditBox(wrap);
      const menu = createContextMenu(wrap);
      const drop = createDropMenu(wrap);
      const notify = createNotice(wrap);
      const { svg } = canvas;
      const getSize = () => { const r = wrap.getBoundingClientRect(); return { w: r.width, h: r.height }; };
      const render = () => {
        const snap = controller.snapshot();
        canvas.draw(snap);
        properties.update(nodeProperties(editor.state().flow, snap.selection));
        linkPanel.update(linkProperties(editor.state().flow, snap.selection));
      };
      const controller = new CanvasController({
        editor,
        selection,
        getSize,
        view: savedView ?? undefined,
        ui: { changed: render, notify, edit: (spec) => edit.open(spec), menu: (p, items, pick) => menu.show(p, items, pick), drop: (p, spec, pick) => drop.show(p, spec, pick) },
      });
      const toolbar = createToolbar({ onAdd: (type) => controller.startAdd(type), onArea: () => controller.startArea(), onFit: () => controller.fit() });
      const properties = createNodeProperties(side, {
        onRename: (id, text) => controller.commitRename(id, text),
        onToggle: (id, name, checked) => controller.toggleSet(id, name, checked),
      });
      const linkPanel = createLinkProperties(side, {
        onStyle: (id, patch) => controller.setLinkStyle(id, patch),
        onFlip: (id) => controller.flipLink(id),
      });
      const unmountConditions = conditionsPanel.mount(side, editor);
      wrap.append(svg);
      body.append(wrap, side);
      root.append(toolbar, body);
      container.append(root);

      const point = (e) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const on = (target, type, fn, options) => { target.addEventListener(type, fn, options); return () => target.removeEventListener(type, fn, options); };
      const offs = [
        on(svg, 'pointerdown', (e) => {
          if (e.button !== 0) return;
          menu.hide();
          svg.setPointerCapture(e.pointerId);
          controller.pointerDown(point(e), e.timeStamp);
        }),
        on(svg, 'pointermove', (e) => controller.pointerMove(point(e))),
        on(svg, 'pointerup', (e) => controller.pointerUp(point(e))),
        on(svg, 'pointercancel', () => controller.pointerUp()),
        on(svg, 'contextmenu', (e) => { e.preventDefault(); controller.contextMenu(point(e)); }),
        on(svg, 'wheel', (e) => { e.preventDefault(); controller.wheel(point(e), e.deltaY); }, { passive: false }),
        on(document, 'keydown', (e) => {
          if (isTyping(e)) return;
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); controller.removeSelection(); }
          else if (e.key === 'Escape') { menu.hide(); drop.hide(); edit.close(); }
        }),
      ];
      const unsubscribe = editor.onChanged(({ kind }) => {
        controller.onModelChanged();
        if (kind === 'load') controller.fit();
        else render();
      });

      if (!savedView) controller.fit();
      else render();

      teardown = () => {
        savedView = controller.view;
        unsubscribe();
        unmountConditions();
        for (const off of offs) off();
        edit.close();
        drop.hide();
        root.remove();
      };
    },
    unmount() {
      teardown?.();
      teardown = null;
    },
  };
}
