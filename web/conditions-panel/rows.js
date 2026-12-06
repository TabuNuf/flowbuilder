// The conditions panel's model with no DOM: one row per condition name, greyed when no node uses it any more.
import { conditionEntries } from '/domain/flow/index.js';

export function conditionRows(flow) {
  return conditionEntries(flow).map((c) => ({ ...c, greyed: !c.used }));
}
