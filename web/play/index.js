// Play mode: the current screen drawn read only with the wireframe renderer, linked elements clickable, a Back control,
// the dead-end note, and the shared conditions panel beside it. The logic lives in session.js.
import { PlaySession } from './session.js';
import { fitScale } from './layout.js';
import { renderElement } from '../wireframe/index.js';

// `conditionsPanel` is the root's shared conditions panel.
export function createPlayMode({ selection, conditionsPanel }) {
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
        const r = wrap.getBoundingClientRect();
        const k = fitScale(snap.screen.size, { w: Math.max(r.width - 32, 1), h: Math.max(r.height - 32, 1) });
        sizer.style.width = `${snap.screen.size.w * k}px`;
        sizer.style.height = `${snap.screen.size.h * k}px`;
        canvas.style.width = `${snap.screen.size.w}px`;
        canvas.style.height = `${snap.screen.size.h}px`;
        canvas.style.transform = `scale(${k})`;
        canvas.replaceChildren(...snap.screen.elements.map((e) => {
          const node = renderElement(document, e);
          if (e.actionId !== undefined) node.classList.add('pl-link');
          return node;
        }));
      }

      const on = (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn); };
      const offs = [
        on(canvas, 'click', (e) => {
          const hit = e.target.closest?.('[data-id]');
          if (hit && canvas.contains(hit)) { session.click(hit.dataset.id); draw(); }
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
