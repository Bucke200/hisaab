import { byId } from './allocate.js';

// nets: [{ userId, net }] with sum(net) = 0.
// Greedy max-creditor / max-debtor matching, deterministic via byId tie-break.
export function simplifyDebts(nets) {
  const byAmount = (a, b) => b.amount - a.amount || byId(a, b);
  const creditors = nets
    .filter((n) => n.net > 0)
    .map((n) => ({ userId: n.userId, amount: n.net }));
  const debtors = nets
    .filter((n) => n.net < 0)
    .map((n) => ({ userId: n.userId, amount: -n.net }));
  const transfers = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const c = creditors[0];
    const d = debtors[0];
    const x = Math.min(c.amount, d.amount);
    transfers.push({ from: d.userId, to: c.userId, amountPaise: x });
    c.amount -= x;
    d.amount -= x;
    if (c.amount === 0) creditors.shift();
    if (d.amount === 0) debtors.shift();
  }
  return transfers;
}
