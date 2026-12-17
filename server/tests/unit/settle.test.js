import { describe, expect, test } from '@jest/globals';
import { simplifyDebts } from '../../src/domain/settle.js';

const A = '665f1c2e8b3e4a0012ab3401';
const B = '665f1c2e8b3e4a0012ab3402';
const C = '665f1c2e8b3e4a0012ab3403';
const D = '665f1c2e8b3e4a0012ab3404';

const P = '665f1c2e8b3e4a0012ab34c0';
const Q = '665f1c2e8b3e4a0012ab34c1';
const R = '665f1c2e8b3e4a0012ab34c2';
const S = '665f1c2e8b3e4a0012ab34c3';
const T = '665f1c2e8b3e4a0012ab34c4';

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

describe('simplifyDebts', () => {
  test('settles equal multi-debtor amounts with debtor user-id tie-breaking', () => {
    expect(
      simplifyDebts([
        { userId: C, net: -100 },
        { userId: A, net: 200 },
        { userId: B, net: -100 },
      ]),
    ).toEqual([
      { from: B, to: A, amountPaise: 100 },
      { from: C, to: A, amountPaise: 100 },
    ]);
  });

  test('settles equal creditors and equal debtors in deterministic paired order', () => {
    expect(
      simplifyDebts([
        { userId: D, net: -100 },
        { userId: B, net: 100 },
        { userId: C, net: -100 },
        { userId: A, net: 100 },
      ]),
    ).toEqual([
      { from: C, to: A, amountPaise: 100 },
      { from: D, to: B, amountPaise: 100 },
    ]);
  });

  test('uses multiple negative nets against one creditor when amounts are equal', () => {
    expect(
      simplifyDebts([
        { userId: C, net: -50 },
        { userId: A, net: 150 },
        { userId: B, net: -50 },
        { userId: D, net: -50 },
      ]),
    ).toEqual([
      { from: B, to: A, amountPaise: 50 },
      { from: C, to: A, amountPaise: 50 },
      { from: D, to: A, amountPaise: 50 },
    ]);
  });

  test('settles the Goa trip in the three A5 transfers, in order', () => {
    const transfers = simplifyDebts([
      { userId: A, net: 80000 },
      { userId: B, net: 30000 },
      { userId: C, net: -20000 },
      { userId: D, net: -90000 },
    ]);

    expect(transfers).toEqual([
      { from: D, to: A, amountPaise: 80000 },
      { from: C, to: B, amountPaise: 20000 },
      { from: D, to: B, amountPaise: 10000 },
    ]);
  });

  test('greedy needs 4 transfers for the 5-member counterexample where 3 are possible', () => {
    // Greedy takes 4 payments. The true optimum is 3:
    // R -> Q 40,000, S -> P 30,000, T -> P 30,000.
    const transfers = simplifyDebts([
      { userId: P, net: 60000 },
      { userId: Q, net: 40000 },
      { userId: R, net: -40000 },
      { userId: S, net: -30000 },
      { userId: T, net: -30000 },
    ]);

    expect(transfers).toEqual([
      { from: R, to: P, amountPaise: 40000 },
      { from: S, to: Q, amountPaise: 30000 },
      { from: T, to: P, amountPaise: 20000 },
      { from: T, to: Q, amountPaise: 10000 },
    ]);
    expect(transfers).toHaveLength(4);
  });

  test('is deterministic and breaks ties by user id regardless of input order', () => {
    const nets = [
      { userId: B, net: 100 },
      { userId: C, net: -200 },
      { userId: A, net: 100 },
    ];
    const expected = [
      { from: C, to: A, amountPaise: 100 },
      { from: C, to: B, amountPaise: 100 },
    ];

    expect(simplifyDebts(nets)).toEqual(expected);
    expect(simplifyDebts([...nets].reverse())).toEqual(expected);
  });

  test('returns no transfers when everyone is settled up', () => {
    expect(simplifyDebts([])).toEqual([]);
    expect(
      simplifyDebts([
        { userId: A, net: 0 },
        { userId: B, net: 0 },
      ]),
    ).toEqual([]);
  });

  test('settles a two-person debt with one transfer', () => {
    expect(
      simplifyDebts([
        { userId: A, net: 5000 },
        { userId: B, net: -5000 },
      ]),
    ).toEqual([{ from: B, to: A, amountPaise: 5000 }]);
  });

  test('ignores zero-net members when matching others', () => {
    expect(
      simplifyDebts([
        { userId: A, net: 0 },
        { userId: B, net: 5000 },
        { userId: C, net: 0 },
        { userId: D, net: -5000 },
      ]),
    ).toEqual([{ from: D, to: B, amountPaise: 5000 }]);
  });

  test('property: 1,000 seeded random balances settle exactly in at most k - 1 transfers', () => {
    const rand = mulberry32(0x5e771e);
    const failures = [];

    for (let caseIndex = 0; caseIndex < 1000; caseIndex += 1) {
      const count = 1 + Math.floor(rand() * 50);
      const memberIds = Array.from({ length: count }, (_, i) =>
        String(i + 1).padStart(24, '0'),
      );
      let sum = 0;
      const nets = memberIds.map((userId) => {
        const net =
          rand() < 0.2 ? 0 : Math.floor(rand() * 2000000000) - 1000000000;
        sum += net;
        return { userId, net };
      });
      nets[nets.length - 1].net -= sum;

      const nonZeroCount = nets.filter((entry) => entry.net !== 0).length;
      const startingBalances = new Map(
        nets.map((entry) => [entry.userId, entry.net]),
      );
      const transfers = simplifyDebts(nets);
      const balances = new Map(startingBalances);

      let transfersValid = true;
      for (const transfer of transfers) {
        const { from, to, amountPaise } = transfer;
        if (
          !Number.isInteger(amountPaise) ||
          amountPaise <= 0 ||
          from === to ||
          !balances.has(from) ||
          !balances.has(to)
        ) {
          transfersValid = false;
          break;
        }
        balances.set(from, balances.get(from) + amountPaise);
        balances.set(to, balances.get(to) - amountPaise);
      }

      const allZero = [...balances.values()].every((balance) => balance === 0);
      const maxTransfers = nonZeroCount === 0 ? 0 : nonZeroCount - 1;
      const countOk = transfers.length <= maxTransfers;

      if (!transfersValid || !allZero || !countOk) {
        failures.push({
          caseIndex,
          nets,
          transfers,
          balances: [...balances.entries()],
          nonZeroCount,
        });
      }
    }

    expect(failures).toEqual([]);
  });
});
