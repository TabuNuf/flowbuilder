// Play mode: the current screen drawn read only with the wireframe renderer, linked elements clickable, a Back control,
// the dead-end note, and the shared conditions panel beside it. The logic lives in session.js.
import { PlaySession } from './session.js';
import { PressTracker, playTyping } from './press.js';
import { fitScale } from '../wireframe/index.js';
import { renderScreen } from '../wireframe/index.js';

// `conditionsPanel` is the root's shared conditions panel; `isModified(event)` says a shortcut key is held; `isTyping(event)`
// says a real field or dialog has the keys.
export function createPlayMode({ selection, conditionsPanel, isTyping = () => false, isModified = () => false }) {
  let teardown = null;
  return {
    name: 'play',
    mount(container, editor) {
      const root = document.createElement('div');
      root.className = 'play';
      const main = document.createElement('div');
      main.className = 'pl-main';
      const bar = document.createElement('div');
      bar.className = 'pl-bar';
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'pl-back';
      back.textContent = 'Back';
      const title = document.createElement('span');
      title.className = 'pl-title';
      const note = document.createElement('span');
      note.className = 'pl-note';
      note.setAttribute('role', 'status');
      bar.append(back, title, note);
      const wrap = document.createElement('div');
      wrap.className = 'pl-canvas-wrap';
      const sizer = document.createElement('div');
      sizer.className = 'pl-sizer';
      const canvas = document.createElement('div');
      canvas.className = 'pl-canvas';
      sizer.append(canvas);
      wrap.append(sizer);
      main.append(bar, wrap);
      const side = document.createElement('aside');
      side.className = 'pl-side';
      root.append(main, side);
      container.append(root);
      const unmountConditions = conditionsPanel.mount(side, editor);

      const session = new PlaySession({ editor, selection });

      function draw() {
        const snap = session.snapshot();
        back.disabled = !snap.canBack;
        note.textContent = snap.note;
        if (!snap.screen) {
          title.textContent = 'This flow has no screens yet';
          canvas.replaceChildren();
          sizer.style.width = sizer.style.height = '0px';
          return;
        }
        title.textContent = snap.screen.name;
        // Inside the pane's border, less its 16px padding each side, so a fitting screen needs no scrollbar.
        const k = fitScale(snap.screen.size, { w: Math.max(wrap.clientWidth - 32, 1), h: Math.max(wrap.clientHeight - 32, 1) });
        sizer.style.width = `${snap.screen.size.w * k}px`;
        sizer.style.height = `${snap.screen.size.h * k}px`;
        canvas.style.width = `${snap.screen.size.w}px`;
        canvas.style.height = `${snap.screen.size.h}px`;
        canvas.style.transform = `scale(${k})`;
        canvas.replaceChildren(renderScreen(document, snap.screen.root, { state: snap.inputs })); // read only: a linked box carries class wf-linked
      }

      const presses = new PressTracker();
      const on = (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn); };
      const offs = [
        on(canvas, 'pointerdown', (e) => { // the canvas redraws, so a click is a press and release on one element, not a click event
          const hit = e.target.closest?.('[data-id]');
          const id = hit && canvas.contains(hit) ? hit.dataset.id : null;
          const slider = e.target.closest?.('.wf-slider');
          presses.down(id, { x: e.clientX, y: e.clientY }, Boolean(slider && canvas.contains(slider)));
          if (!slider || !canvas.contains(slider)) return;
          const set = (ev) => { const r = slider.getBoundingClientRect(); session.drag(slider.dataset.id, (ev.clientX - r.left) / r.width); draw(); };
          const stop = () => { window.removeEventListener('pointermove', set); window.removeEventListener('pointerup', stop); };
          window.addEventListener('pointermove', set);
          window.addEventListener('pointerup', stop);
          set(e);
        }),
        on(window, 'pointerup', (e) => {
          const target = document.elementFromPoint?.(e.clientX, e.clientY) ?? e.target;
          const hit = target.closest?.('[data-id]');
          const id = hit && canvas.contains(hit) ? hit.dataset.id : null;
          if (!presses.up(id, { x: e.clientX, y: e.clientY })) return;
          const item = target.closest?.('[data-index]');
          session.click(id, { index: item && hit.contains(item) ? Number(item.dataset.index) : undefined });
          draw();
        }),
        on(window, 'keydown', (e) => { // typing in the focused text field
          if (!playTyping(e, session, { isTyping, isModified })) return;
          e.preventDefault();
          draw();
        }),
        on(back, 'click', () => { session.back(); draw(); }),
        on(window, 'resize', draw),
      ];
      const unsubscribe = editor.onChanged(() => { session.onModelChanged(); draw(); });

      session.start();
      draw();
      requestAnimationFrame(draw); // the pane has its size once laid out

      teardown = () => {
        unsubscribe();
        unmountConditions();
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
