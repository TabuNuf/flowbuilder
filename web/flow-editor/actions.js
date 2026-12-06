// What the context menu offers for a node, a link or an area, with no DOM.
export function contextItems(flow, target) {
  if (target.kind === 'area') return [{ id: 'rename', label: 'Rename' }, { id: 'delete', label: 'Delete area' }];
  if (target.kind === 'link') {
    const link = flow.links.find((l) => l.id === target.id);
    if (!link) return [];
    const items = [];
    if (flow.nodes.find((n) => n.id === link.from)?.type === 'condition') items.push({ id: 'swap', label: 'Swap true and false' });
    items.push({ id: 'delete', label: 'Delete link' });
    return items;
  }
  const node = flow.nodes.find((n) => n.id === target.id);
  if (!node) return [];
  const items = [];
  if (node.type === 'screen' && flow.startScreenId !== node.id) items.push({ id: 'start', label: 'Make start screen' });
  items.push({ id: 'rename', label: 'Rename' });
  if (node.type === 'condition') items.push({ id: 'condition', label: 'Edit condition name' });
  items.push({ id: 'delete', label: node.type === 'screen' ? 'Delete (move to bin)' : 'Delete' });
  return items;
}
