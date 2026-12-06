// Flow mode: the node canvas. Wires the controller to the page: pointer events in, SVG out.
import { CanvasController } from './controller.js';
import { createCanvas } from './render.js';
import { createToolbar, createEditBox, createContextMenu, createDropMenu } from './chrome.js';
import { nodeProperties, createNodeProperties, createSelectionCount, showConditions } from './properties.js';
import { linkProperties, createLinkProperties } from './link-properties.js';
import { colourModel, createColourPanel } from './colour-panel.js';
import { zoomKey } from '../viewport/index.js';
import { flowKey, runFlowKey, isDuplicateKey } from './keys.js';

// `conditionsPanel` is the root's shared conditions panel, drawn at the right of the canvas.
export function createFlowEditor({ selection, conditionsPanel, isTyping, isMod, isZoomWheel, isFree = () => false, isModified = () => false, notify }) {
  let savedView = null; // the view survives a trip to another mode
  let teardown = null;
  let switches = { hideActions: false, animate: true }; // the toolbar switches, kept for the session like the place
  let toolbarPlace; // where the floating toolbar was left, kept across mode switches (not saved in the file)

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
      const edit = createEditBox(wrap, isMod);
      const menu = createContextMenu(wrap);
      const drop = createDropMenu(wrap);
      const { svg } = canvas;
      const getSize = () => { const r = wrap.getBoundingClientRect(); return { w: r.width, h: r.height }; };
      const render = () => {
        const snap = controller.snapshot();
        canvas.draw(snap);
        switches = controller.switches;
        toolbar.sync(switches);
        properties.update(nodeProperties(editor.state().flow, snap.selection));
        linkPanel.update(linkProperties(editor.state().flow, snap.selection));
        colours.update(colourModel(editor.state().flow, snap.selection));
        count.update(snap.count);
        conditionsHost.hidden = !showConditions(snap.count);
      };
      const controller = new CanvasController({
        editor,
        selection,
        getSize,
        view: savedView ?? undefined,
        switches,
        ui: { changed: render, notify, edit: (spec) => edit.open(spec), menu: (p, items, pick) => menu.show(p, items, pick), drop: (p, spec, pick) => drop.show(p, spec, pick) },
      });
      const toolbar = createToolbar({ onAdd: (type) => controller.startAdd(type), onArea: () => controller.startArea(), onFit: () => controller.fit(), onSwitch: (name) => controller.toggleSwitch(name), place: toolbarPlace, onPlace: (pos) => { toolbarPlace = pos; }, getBounds: getSize });
      const properties = createNodeProperties(side, {
        onRename: (id, text) => controller.commitRename(id, text),
        onToggle: (id, name, checked) => controller.toggleSet(id, name, checked),
        isMod,
      });
      const count = createSelectionCount(side);
      const linkPanel = createLinkProperties(side, {
        onStyle: (id, patch) => controller.setLinkStyle(id, patch),
        onFlip: (id) => controller.flipLink(id),
      });
      const colours = createColourPanel(side, { onColour: (kind, id, key, value) => controller.setColour(kind, id, key, value) });
      const conditionsHost = document.createElement('div');
      side.append(conditionsHost);
      const unmountConditions = conditionsPanel.mount(conditionsHost, editor);
      wrap.append(svg, toolbar);
      body.append(wrap, side);
      root.append(body);
      container.append(root);
      toolbar.settle();

      const point = (e) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const on = (target, type, fn, options) => { target.addEventListener(type, fn, options); return () => target.removeEventListener(type, fn, options); };
      let space = false; // Space held: a drag pans
      const offs = [
        on(svg, 'pointerdown', (e) => {
          if (e.button !== 0 && e.button !== 1) return;
          e.preventDefault();
          menu.hide();
          svg.setPointerCapture(e.pointerId);
          controller.pointerDown(point(e), e.timeStamp, { pan: space || e.button === 1, shift: e.shiftKey });
        }),
        on(svg, 'pointermove', (e) => controller.pointerMove(point(e), { free: isFree(e) })),
        on(svg, 'pointerup', (e) => controller.pointerUp(point(e))),
        on(svg, 'pointercancel', () => controller.pointerUp()),
        on(svg, 'contextmenu', (e) => { e.preventDefault(); controller.contextMenu(point(e)); }),
        on(svg, 'wheel', (e) => { e.preventDefault(); controller.wheel(point(e), e.deltaY, { zoom: isZoomWheel(e), deltaX: e.deltaX }); }, { passive: false }),
        on(document, 'keydown', (e) => {
          if (isTyping(e)) return;
          const zoom = isMod(e) && !e.altKey ? zoomKey(e.key) : null;
          if (e.key === ' ') { e.preventDefault(); space = true; }
          else if (zoom) { e.preventDefault(); controller.zoomStep(zoom); }
          else if (isDuplicateKey(e, isMod(e))) { e.preventDefault(); controller.duplicateSelection(); }
          else if (isMod(e) && !e.altKey && e.key.toLowerCase() === 'a') { e.preventDefault(); controller.selectAll(); }
          else {
            const act = flowKey(e, { typing: isTyping(e), modified: isModified(e) });
            if (!act) return;
            e.preventDefault();
            runFlowKey(act, controller, () => { menu.hide(); drop.hide(); edit.close(); });
          }
        }),
        on(document, 'keyup', (e) => { if (e.key === ' ') space = false; }),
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
