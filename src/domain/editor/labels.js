// What the command labels and the compound commands share: names for the history panel and the one-entry loop.
import { findElement } from '../screens/index.js';

export const nodeName = ({ flow }, id) => flow.node(id)?.name ?? id;
export const elementLabel = ({ screens }, screenId, id) => { const s = screens.get(screenId); return (s && findElement(s.root, id)?.label) || id; };
export const areaName = ({ flow }, id) => flow.areas().find((a) => a.id === id)?.name ?? id;
export const quote = (text) => `"${text}"`;

// Several elements in one entry: the first refusal stops the command, and the Editor rolls the rest back.
export function each(items, fn) {
  for (const item of items) {
    const res = fn(item);
    if (!res.ok) return res;
  }
  return { ok: true };
}
