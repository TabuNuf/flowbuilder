// The link rules and the optional link style, as pure functions over node and link lists.
export const LINE_STYLES = ['solid', 'dashed', 'dotted'];
export const WEIGHTS = ['normal', 'bold'];
export const MIN_SCREEN = { w: 120, h: 48 };
export const MIN_ACTION = 48; // an action is a circle: this is its smallest diameter
export const MIN_CONDITION = { w: 64, h: 48 };
export const MIN_NOTE = { w: 120, h: 64 };
const MINS = { condition: MIN_CONDITION, note: MIN_NOTE, screen: MIN_SCREEN };

// The reason a node of this type cannot be w by h, or null when it can.
export function checkSize(type, w, h) {
  if (!Number.isFinite(w) || !Number.isFinite(h)) return 'A size needs two numbers';
  if (type === 'action') {
    if (w !== h) return 'An action stays a circle';
    return w < MIN_ACTION ? `An action is at least ${MIN_ACTION} across` : null;
  }
  const min = MINS[type] ?? MIN_SCREEN;
  return w < min.w || h < min.h ? `A ${type} is at least ${min.w} x ${min.h}` : null;
}

const refuse = (reason) => ({ ok: false, reason });

// Whether a link between these two node ids is a note link: a note on either end.
export function isNoteLink(nodes, from, to) { return nodes.some((n) => (n.id === from || n.id === to) && n.type === 'note'); }

// The links the rules count: never a note link.
const ruled = (links) => links.filter((l) => !l.note);

// The screen an action sits on, or null while it is not linked from one.
export function actionScreenOf(nodes, links, actionId) {
  const link = ruled(links).find((l) => l.to === actionId && nodes.find((n) => n.id === l.from)?.type === 'screen');
  return link ? link.from : null;
}

// Whether a link from `from` to `to` (with a condition's `exit`) is allowed among these nodes and links.
// A note link joins a note to any other node and follows none of the rules below; its exit is ignored.
export function checkLink(nodes, all, from, to, exit) {
  const a = nodes.find((n) => n.id === from), b = nodes.find((n) => n.id === to);
  if (!a || !b) return refuse('A link needs two existing nodes');
  if (from === to) return refuse('A node cannot link to itself');
  if (a.type === 'note' || b.type === 'note') return { ok: true };
  const links = ruled(all);
  if (a.type !== 'condition' && exit !== undefined) return refuse('Only a condition exit is true or false');
  if (a.type === 'screen') {
    if (b.type !== 'action') return refuse('A screen links only to its own actions');
    if (actionScreenOf(nodes, links, to) !== null) return refuse('That action already leaves a screen');
  } else if (a.type === 'action') {
    if (b.type === 'action') return refuse('An action leads to a screen or a condition');
    if (links.some((l) => l.from === from)) return refuse('An action leads to only one place');
  } else {
    if (b.type === 'condition') return refuse('A condition exit leads to a screen or an action');
    if (typeof exit !== 'boolean') return refuse('A condition exit is true or false');
    if (links.some((l) => l.from === from && l.exit === exit)) return refuse(`The ${exit} exit is already used`);
  }
  return { ok: true };
}

// The link with its note flag in step with its ends: set on a note link, absent on any other.
export function noteFlagged(nodes, link) {
  const { note, ...rest } = link;
  if (!isNoteLink(nodes, link.from, link.to)) return rest;
  delete rest.exit;
  return { ...rest, note: true };
}

// The link reversed, without its exit, or the refusal when the reversed link breaks a rule among `others`.
export function flipped(nodes, others, link) {
  const checked = checkLink(nodes, others, link.to, link.from, undefined);
  const { exit, ...rest } = link;
  return checked.ok ? { ok: true, link: { ...rest, from: link.to, to: link.from } } : checked;
}

// The link with one end ("from" or "to") on another node, or the refusal. A condition exit stays with its condition;
// moved to a condition, the start takes the first free exit, moved to anything else it has none.
export function reconnected(nodes, others, link, end, nodeId) {
  if (end !== 'from' && end !== 'to') return refuse('An end is from or to');
  const next = { ...link, [end]: nodeId };
  let exit = link.exit;
  if (end === 'from' && nodeId !== link.from) {
    exit = nodes.find((n) => n.id === nodeId)?.type === 'condition' ? [true, false].find((e) => !others.some((l) => l.from === nodeId && l.exit === e)) : undefined;
  }
  const checked = checkLink(nodes, others, next.from, next.to, exit);
  if (!checked.ok) return checked;
  if (exit === undefined) delete next.exit;
  else next.exit = exit;
  return { ok: true, link: noteFlagged(nodes, next) };
}

// Sets a link's bend points [{x, y}] in world units; an empty list removes the field, so a straight link saves nothing extra.
export function applyLinkPoints(link, points) {
  if (!Array.isArray(points) || !points.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return refuse('A bend point needs two numbers');
  if (points.length) link.points = points.map((p) => ({ x: p.x, y: p.y }));
  else delete link.points;
  return { ok: true };
}

// Applies a style patch {both, line, weight} to a link; a default value removes its field. Returns a refusal or {ok: true}.
// A note link is always one way.
export function applyLinkStyle(link, style) {
  if (!style || typeof style !== 'object') return refuse('A link style needs values');
  if ('both' in style && typeof style.both !== 'boolean') return refuse('Both ways is true or false');
  if (link.note && style.both === true) return refuse('A note link is one way');
  if ('line' in style && !LINE_STYLES.includes(style.line)) return refuse('A line is solid, dashed or dotted');
  if ('weight' in style && !WEIGHTS.includes(style.weight)) return refuse('A weight is normal or bold');
  const defaults = { both: false, line: 'solid', weight: 'normal' };
  for (const key of Object.keys(defaults)) {
    if (!(key in style)) continue;
    if (style[key] === defaults[key]) delete link[key];
    else link[key] = style[key];
  }
  return { ok: true };
}
