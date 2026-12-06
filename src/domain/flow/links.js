// The flow's links: one list, each change checked by the link rules against the nodes the graph passes in.
import { applyLinkStyle, applyLinkPoints, applyLinkAnchor, checkLink, flipped, reconnected, isNoteLink } from './linkrules.js';

const refuse = (reason) => ({ ok: false, reason });
const copy = (value) => JSON.parse(JSON.stringify(value));

export class LinkList {
  #list = [];

  list() { return copy(this.#list); }
  get(id) { const l = this.#find(id); return l ? copy(l) : null; }
  outgoing(id) { return copy(this.#list.filter((l) => l.from === id)); }
  incoming(id) { return copy(this.#list.filter((l) => l.to === id)); }

  // The live list, read only, for the rules inside this module.
  raw() { return this.#list; }

  check(nodes, from, to, exit) { return checkLink(nodes, this.#list, from, to, exit); }

  add(id, nodes, from, to, exit) {
    const checked = this.check(nodes, from, to, exit);
    if (!checked.ok) return checked;
    const link = { id, from, to };
    if (isNoteLink(nodes, from, to)) link.note = true;
    else if (exit !== undefined) link.exit = exit;
    this.#list.push(link);
    return { ok: true, id };
  }

  setStyle(id, style) { const l = this.#find(id); return l ? applyLinkStyle(l, style) : refuse('No such link'); }
  setPoints(id, points) { const l = this.#find(id); return l ? applyLinkPoints(l, points) : refuse('No such link'); }
  setAnchor(id, end, anchor) { const l = this.#find(id); return l ? applyLinkAnchor(l, end, anchor) : refuse('No such link'); }
  flip(id, nodes) { return this.#replace(id, (link, others) => flipped(nodes, others, link)); }
  reconnect(id, nodes, end, nodeId) { return this.#replace(id, (link, others) => reconnected(nodes, others, link, end, nodeId)); }

  remove(id) {
    const at = this.#list.findIndex((l) => l.id === id);
    if (at < 0) return refuse('No such link');
    this.#list.splice(at, 1);
    return { ok: true };
  }

  // Copies of the links with an end on one of `ids`.
  touching(ids) { return copy(this.#list.filter((l) => ids.includes(l.from) || ids.includes(l.to))); }

  // Drops every link with an end on one of `ids`.
  drop(ids) { this.#list = this.#list.filter((l) => !ids.includes(l.from) && !ids.includes(l.to)); }

  // Puts binned links back; one to a node that is gone, or that now breaks a rule, is dropped. Returns how many were.
  restore(links, nodes) {
    let dropped = 0;
    for (const l of links) {
      const there = nodes.some((n) => n.id === l.from) && nodes.some((n) => n.id === l.to);
      if (!there || !this.check(nodes, l.from, l.to, l.exit).ok) { dropped++; continue; }
      this.#list.push(l);
    }
    return dropped;
  }

  // `ids` is the set of node ids the links may end on.
  static fromJSON(list, ids) {
    for (const l of list) {
      if (!l || typeof l.id !== 'string' || !ids.has(l.from) || !ids.has(l.to)) throw new Error('The flow has a link to a missing node');
    }
    const links = new LinkList();
    links.#list = copy(list);
    return links;
  }

  // Swaps a link for what `make(link, otherLinks)` returns ({ok, link}), keeping its place; a refusal changes nothing.
  #replace(id, make) {
    const at = this.#list.findIndex((l) => l.id === id);
    if (at < 0) return refuse('No such link');
    const res = make(this.#list[at], this.#list.filter((_, i) => i !== at));
    if (res.ok) this.#list[at] = res.link;
    return res.ok ? { ok: true } : res;
  }

  #find(id) { return this.#list.find((l) => l.id === id); }
}
