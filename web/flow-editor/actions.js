// What the context menu offers for a node, with no DOM.
export function contextItems(flow, target) {
  if (target.kind !== 'node') return [];
  const node = flow.nodes.find((n) => n.id === target.id);
  if (!node) return [];
  const items = [];
  if (node.type === 'screen' && flow.startScreenId !== node.id) items.push({ id: 'start', label: 'Make start screen' });
  items.push({ id: 'rename', label: 'Rename' });
  if (node.type === 'condition') items.push({ id: 'condition', label: 'Edit condition name' });
  items.push({ id: 'delete', label: node.type === 'screen' ? 'Delete (move to bin)' : 'Delete' });
  return items;
}
