// Play's navigation rules, pure: where a click on an action leads, through conditions, and what the conditions are afterwards.
// `flow` is the flow's JSON (nodes, links); `conditions` maps a name to true or false, and a missing name is false.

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
