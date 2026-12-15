// Plain < and > on the 24-character hex ids. localeCompare depends on the
// Node/ICU build's collation, so it could reorder ties between environments.
export const byId = (a, b) =>
  a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;

// total: integer paise; parts: [{ userId, weight }] with integer weight > 0
export function allocate(total, parts) {
  const W = parts.reduce((sum, p) => sum + p.weight, 0);
  const rows = parts.map((p) => ({
    userId: p.userId,
    share: Math.floor((total * p.weight) / W),
    rem: (total * p.weight) % W,
  }));
  const leftover = total - rows.reduce((sum, r) => sum + r.share, 0);
  const order = [...rows].sort((a, b) => b.rem - a.rem || byId(a, b));
  for (let i = 0; i < leftover; i++) order[i].share += 1;
  return rows.map(({ userId, share }) => ({ userId, amountPaise: share }));
}
