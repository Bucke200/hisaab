import { describe, expect, test } from '@jest/globals';
import { computeNet } from '../../src/domain/balances.js';

const A = '665f1c2e8b3e4a0012ab3401';
const B = '665f1c2e8b3e4a0012ab3402';
const C = '665f1c2e8b3e4a0012ab3403';
const D = '665f1c2e8b3e4a0012ab3404';

const row = (userId, amountPaise) => ({ userId, amountPaise });

const mulberry32 = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('computeNet', () => {
  test('computes the Goa trip nets (A4 worked example)', () => {
    const nets = computeNet(
      [A, B, C, D],
      // Paid: E1 A 120,000; E2 B 90,000; E3 C 40,000.
      [row(C, 40000), row(B, 90000), row(A, 120000)],
      [
        row(A, 40000), // E1 30,000 + E3 10,000
        row(B, 60000), // E1 30,000 + E2 30,000
        row(C, 60000), // E1 30,000 + E2 30,000
        row(D, 90000), // E1 30,000 + E2 30,000 + E3 30,000
      ],
      [],
      [],
    );

    expect(nets).toEqual([
      { userId: A, net: 80000 },
      { userId: B, net: 30000 },
      { userId: C, net: -20000 },
      { userId: D, net: -90000 },
    ]);
    expect(nets.reduce((sum, entry) => sum + entry.net, 0)).toBe(0);
  });

  test('settlement from D to A of 80,000 paise moves D to -10,000 and A to 0 (A4)', () => {
    const nets = computeNet(
      [A, B, C, D],
      [row(A, 120000), row(B, 90000), row(C, 40000)],
      [row(A, 40000), row(B, 60000), row(C, 60000), row(D, 90000)],
      [row(D, 80000)],
      [row(A, 80000)],
    );

    expect(nets).toEqual([
      { userId: A, net: 0 },
      { userId: B, net: 30000 },
      { userId: C, net: -20000 },
      { userId: D, net: -10000 },
    ]);
  });

  test('includes a member with no activity at 0 and preserves member order', () => {
    const nets = computeNet(
      [C, A, B],
      [row(A, 10000)],
      [row(B, 10000)],
      [],
      [],
    );

    expect(nets).toEqual([
      { userId: C, net: 0 },
      { userId: A, net: 10000 },
      { userId: B, net: -10000 },
    ]);
  });

  test('returns every member at 0 when all four lists are empty', () => {
    expect(computeNet([A, B], [], [], [], [])).toEqual([
      { userId: A, net: 0 },
      { userId: B, net: 0 },
    ]);
  });

  test('applies paid - owed + sent - received', () => {
    const nets = computeNet(
      [A],
      [row(A, 50000)],
      [row(A, 12000)],
      [row(A, 7000)],
      [row(A, 2000)],
    );

    expect(nets).toEqual([{ userId: A, net: 43000 }]);
  });

  test('property: 1,000 seeded random histories always sum to zero', () => {
    const rand = mulberry32(0xb41a4ce5);
    const failures = [];

    for (let caseIndex = 0; caseIndex < 1000; caseIndex += 1) {
      const count = 1 + Math.floor(rand() * 50);
      const memberIds = Array.from({ length: count }, (_, i) =>
        String(i + 1).padStart(24, '0'),
      );
      const paid = [];
      const owed = [];
      const sent = [];
      const received = [];

      const expenseCount = Math.floor(rand() * 6);
      for (let e = 0; e < expenseCount; e += 1) {
        const total = 1 + Math.floor(rand() * 1000000000);
        const payer = memberIds[Math.floor(rand() * count)];
        paid.push({ userId: payer, amountPaise: total });

        const participants = memberIds.filter(() => rand() < 0.5);
        if (participants.length === 0) {
          participants.push(memberIds[Math.floor(rand() * count)]);
        }
        let remaining = total;
        for (let p = 0; p < participants.length; p += 1) {
          const share =
            p === participants.length - 1
              ? remaining
              : Math.floor(rand() * (remaining + 1));
          owed.push({ userId: participants[p], amountPaise: share });
          remaining -= share;
        }
      }

      const settlementCount = count > 1 ? Math.floor(rand() * 7) : 0;
      for (let s = 0; s < settlementCount; s += 1) {
        const fromIndex = Math.floor(rand() * count);
        let toIndex = Math.floor(rand() * (count - 1));
        if (toIndex >= fromIndex) toIndex += 1;
        const amountPaise = 1 + Math.floor(rand() * 100000000);
        sent.push({ userId: memberIds[fromIndex], amountPaise });
        received.push({ userId: memberIds[toIndex], amountPaise });
      }

      const nets = computeNet(memberIds, paid, owed, sent, received);
      const sum = nets.reduce((acc, entry) => acc + entry.net, 0);
      const orderOk =
        nets.length === memberIds.length &&
        nets.every(
          (entry, i) =>
            entry.userId === memberIds[i] && Number.isInteger(entry.net),
        );

      if (!orderOk || sum !== 0) {
        failures.push({ caseIndex, nets, sum, orderOk });
      }
    }

    expect(failures).toEqual([]);
  });
});
