// Play's navigation rules, pure: where a click on an action leads, through conditions, and what the conditions are afterwards.
// `flow` is the flow's JSON (nodes, links); `conditions` maps a name to true or false, and a missing name is false.

import { actionScreenOf } from './linkrules.js';

const dead = (deadEnd, conditions) => ({ deadEnd, conditions });

// The screen Play starts on: the selected screen if it still is one, else the flow's start screen, else the first screen, else null.
export function startScreenId(flow, selectedId = null) {
  const isScreen = (id) => flow.nodes.some((n) => n.id === id && n.type === 'screen');
  if (selectedId && isScreen(selectedId)) return selectedId;
  if (flow.startScreenId && isScreen(flow.startScreenId)) return flow.startScreenId;
  return flow.nodes.find((n) => n.type === 'screen')?.id ?? null;
}

// Clicking an action turns the conditions in its sets[] true, then its link is followed: straight to a screen, or through
// condition nodes (each takes its true or false exit by the value, sets included) and further actions until a screen is reached.
// Returns {screenId, conditions} with the conditions after the sets, or {deadEnd: reason, conditions} with the conditions
// unchanged, because a click that goes nowhere changes nothing. Only the clicked action's sets apply, not those of actions passed on the way.
export function next(flow, actionId, conditions = {}) {
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const clicked = byId.get(actionId);
  if (clicked?.type !== 'action') return dead('That is not an action', { ...conditions });
  const after = { ...conditions };
  for (const name of clicked.sets ?? []) after[name] = true;

  const seen = new Set([clicked.id]);
  let at = clicked;
  for (;;) {
    const exits = flow.links.filter((l) => l.from === at.id && !l.note); // Play never follows a note link
    let link;
    if (at.type === 'condition') {
      const value = after[at.condition] === true;
      link = exits.find((l) => l.exit === value);
      if (!link) return dead(`The ${value} exit of "${at.name}" leads nowhere`, { ...conditions });
    } else {
      link = exits[0];
      if (!link) return dead(`"${at.name}" leads nowhere`, { ...conditions });
    }
    const target = byId.get(link.to);
    if (!target) return dead(`"${at.name}" leads to something that is gone`, { ...conditions });
    if (target.type === 'screen') return { screenId: target.id, conditions: after };
    if (seen.has(target.id)) return dead(`The flow loops at "${target.name}"`, { ...conditions });
    seen.add(target.id);
    at = target;
  }
}

// One arrow per action and screen it can reach, for the map of screens: from the action's own screen to every screen found
// through its link, following both exits of a condition and passing through further actions; a loop stops. An action not on a
// screen gives none. Each {from, to, actionId, label: the action's name}, in the flow's action order.
export function screenArrows(flow) {
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const arrows = [];
  for (const action of flow.nodes.filter((n) => n.type === 'action')) {
    const from = actionScreenOf(flow.nodes, flow.links, action.id);
    if (!from) continue;
    const seen = new Set([action.id]);
    const reached = new Set();
    const walk = (id) => {
      for (const link of flow.links.filter((l) => l.from === id && !l.note)) {
        const target = byId.get(link.to);
        if (!target) continue;
        if (target.type === 'screen') reached.add(target.id);
        else if (!seen.has(target.id)) { seen.add(target.id); walk(target.id); }
      }
    };
    walk(action.id);
    for (const to of reached) arrows.push({ from, to, actionId: action.id, label: action.name });
  }
  return arrows;
}
