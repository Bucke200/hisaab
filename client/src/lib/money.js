// Client-side mirror of server/src/domain/money.js and allocate.js (DESIGN.md A1/A2).
// The client copy only previews splits; the server recomputes everything. Both
// copies are tested against the same worked examples.

export function parseRupees(input) {
  if (typeof input !== 'string') {
    throw new Error('Enter an amount in rupees');
  }
  const cleaned = input.replace(/[,\s]/g, '');
  if (cleaned === '') {
    throw new Error('Enter an amount in rupees');
  }
  if (/^\d+\.\d{3,}$/.test(cleaned)) {
    throw new Error('Use at most 2 decimal places');
  }
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new Error('Enter a valid rupee amount');
  }
  const rupees = Number(match[1]);
  const paisePart = (match[2] ?? '').padEnd(2, '0');
  const paise = rupees * 100 + Number(paisePart);
  if (paise === 0) {
    throw new Error('Amount must be greater than 0');
  }
  return paise;
}

export function parsePercent(input) {
  if (typeof input !== 'string') {
    throw new Error('Enter a percentage');
  }
  const cleaned = input.replace(/[,\s]/g, '');
  if (cleaned === '') {
    throw new Error('Enter a percentage');
  }
  if (/^\d+\.\d{3,}$/.test(cleaned)) {
    throw new Error('Use at most 2 decimal places');
  }
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new Error('Enter a valid percentage');
  }
  const whole = Number(match[1]);
  const paisePart = (match[2] ?? '').padEnd(2, '0');
  const bp = whole * 100 + Number(paisePart);
  if (bp < 1 || bp > 10000) {
    throw new Error('Enter a percentage between 0.01 and 100');
  }
  return bp;
}

const rupeesFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function formatPaise(paise) {
  return rupeesFormatter.format(paise / 100);
}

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
