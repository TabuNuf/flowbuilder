// "Leads to" from Screens: links a clickable element to a screen across the flow and the screens, so the Editor records it as one step.
import { COMPONENTS, ROOT_ID, findElement } from '../screens/index.js';

const refuse = (reason) => ({ ok: false, reason });
const ACTION_GAP = { x: 160, y: 72 }; // where a new action lands beside its screen node in Flow

// `targetId` is a screen of the flow, or null for no link. A generated element moves or deletes its action; a plain one
// gets a new action named by its label, which then is its generated element (sync adds no second button).
export function linkElement(flow, screens, screenId, elementId, targetId) {
  const screen = screens.get(screenId);
  const e = screen && elementId !== ROOT_ID ? findElement(screen.root, elementId) : null;
  if (!e) return refuse('No such element');
  if (targetId !== null) {
    if (flow.node(targetId)?.type !== 'screen') return refuse('An element leads to a screen');
    if (targetId === screenId) return refuse('Pick another screen');
  }
  if (e.actionId !== undefined) return moveLink(flow, screens, screenId, e, targetId);
  if (targetId === null) return { ok: true };
  const node = flow.node(screenId);
  const name = String(e.label ?? '').trim() || COMPONENTS[e.type].name;
  const count = flow.screenActions(screenId).length;
  const action = flow.addNode('action', { name, x: node.x + (node.w ?? 200) / 2 + ACTION_GAP.x, y: node.y + count * ACTION_GAP.y });
  if (!action.ok) return action;
  const steps = [() => screens.setElementAction(screenId, elementId, action.id), () => flow.addLink(screenId, action.id), () => flow.addLink(action.id, targetId)];
  for (const step of steps) {
    const res = step();
    if (!res.ok) return res;
  }
  return { ok: true, actionId: action.id };
}

function moveLink(flow, screens, screenId, e, targetId) {
  if (targetId === null) {
    screens.setElementAction(screenId, e.id, null);
    return flow.removeNode(e.actionId);
  }
  for (const link of flow.outgoing(e.actionId)) flow.removeLink(link.id);
  return flow.addLink(e.actionId, targetId);
}
