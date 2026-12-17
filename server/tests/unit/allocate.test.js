import { describe, expect, test } from '@jest/globals';
import { allocate, byId } from '../../src/domain/allocate.js';

const A = '665f1c2e8b3e4a0012ab3401';
const B = '665f1c2e8b3e4a0012ab3402';
const C = '665f1c2e8b3e4a0012ab3403';
const D = '665f1c2e8b3e4a0012ab3404';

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

describe('byId', () => {
  test('compares userId with plain < and >', () => {
    expect(byId({ userId: A }, { userId: B })).toBeLessThan(0);
    expect(byId({ userId: B }, { userId: A })).toBeGreaterThan(0);
    expect(byId({ userId: A }, { userId: A })).toBe(0);
  });
});

describe('allocate', () => {
  test('handles a single participant and returns the whole zero or positive total', () => {
    expect(allocate(0, [{ userId: A, weight: 10000 }])).toEqual([
      { userId: A, amountPaise: 0 },
    ]);
    expect(allocate(123456, [{ userId: A, weight: 10000 }])).toEqual([
      { userId: A, amountPaise: 123456 },
    ]);
  });

  test('distributes two leftover paise to the highest remainders regardless of input order', () => {
    const parts = [
      { userId: D, weight: 4 },
      { userId: B, weight: 2 },
      { userId: A, weight: 1 },
      { userId: C, weight: 3 },
    ];

    expect(allocate(7, parts)).toEqual([
      { userId: D, amountPaise: 3 },
      { userId: B, amountPaise: 1 },
      { userId: A, amountPaise: 1 },
      { userId: C, amountPaise: 2 },
    ]);
  });

  test('breaks duplicate-weight remainder ties by ascending user id', () => {
    expect(
      allocate(10, [
        { userId: C, weight: 3 },
        { userId: B, weight: 3 },
        { userId: A, weight: 3 },
      ]),
    ).toEqual([
      { userId: C, amountPaise: 3 },
      { userId: B, amountPaise: 3 },
      { userId: A, amountPaise: 4 },
    ]);
  });

  test('splits ₹100 equally among A, B and C (A2 worked example)', () => {
    const result = allocate(10000, [
      { userId: A, weight: 1 },
      { userId: B, weight: 1 },
      { userId: C, weight: 1 },
    ]);

    expect(result).toEqual([
      { userId: A, amountPaise: 3334 },
      { userId: B, amountPaise: 3333 },
      { userId: C, amountPaise: 3333 },
    ]);
  });

  test('splits ₹999.99 at 33.33% / 33.33% / 33.34% (A2 worked example)', () => {
    const result = allocate(99999, [
      { userId: A, weight: 3333 },
      { userId: B, weight: 3333 },
      { userId: C, weight: 3334 },
    ]);

    expect(result).toEqual([
      { userId: A, amountPaise: 33330 },
      { userId: B, amountPaise: 33330 },
      { userId: C, amountPaise: 33339 },
    ]);
  });

  test('gives the same share per user when participant order changes', () => {
    const forward = allocate(10000, [
      { userId: A, weight: 1 },
      { userId: B, weight: 1 },
      { userId: C, weight: 1 },
    ]);
    const reversed = allocate(10000, [
      { userId: C, weight: 1 },
      { userId: B, weight: 1 },
      { userId: A, weight: 1 },
    ]);

    const toMap = (rows) =>
      Object.fromEntries(rows.map((row) => [row.userId, row.amountPaise]));

    expect(toMap(reversed)).toEqual(toMap(forward));
    expect(reversed.map((row) => row.userId)).toEqual([C, B, A]);
  });

  test('gives 1 paisa to the smallest user id and 0 to the others', () => {
    const result = allocate(1, [
      { userId: B, weight: 1 },
      { userId: C, weight: 1 },
      { userId: A, weight: 1 },
    ]);

    expect(result).toEqual([
      { userId: B, amountPaise: 0 },
      { userId: C, amountPaise: 0 },
      { userId: A, amountPaise: 1 },
    ]);
  });

  test('handles the maximum total at 10,000 bp without overflow', () => {
    expect(allocate(1000000000, [{ userId: A, weight: 10000 }])).toEqual([
      { userId: A, amountPaise: 1000000000 },
    ]);

    const two = allocate(1000000000, [
      { userId: A, weight: 3333 },
      { userId: B, weight: 3334 },
    ]);
    expect(two.reduce((sum, row) => sum + row.amountPaise, 0)).toBe(1000000000);
    expect(two.every((row) => row.amountPaise >= 0)).toBe(true);
  });

  test('supports arbitrary integer weights such as 2 : 1 : 1 shares', () => {
    expect(
      allocate(100, [
        { userId: A, weight: 2 },
        { userId: B, weight: 1 },
        { userId: C, weight: 1 },
      ]),
    ).toEqual([
      { userId: A, amountPaise: 50 },
      { userId: B, amountPaise: 25 },
      { userId: C, amountPaise: 25 },
    ]);
  });

  test('property: 1,000 seeded random cases preserve all allocation invariants', () => {
    const rand = mulberry32(0x5eed1234);
    const failures = [];

    for (let caseIndex = 0; caseIndex < 1000; caseIndex += 1) {
      const total = 1 + Math.floor(rand() * 1000000000);
      const count = 1 + Math.floor(rand() * 50);
      const equalWeights = caseIndex % 2 === 0;
      const parts = Array.from({ length: count }, (_, i) => ({
        userId: String(i + 1).padStart(24, '0'),
        weight: equalWeights ? 1 : 1 + Math.floor(rand() * 10000),
      }));

      const shares = allocate(total, parts);
      const weightSum = parts.reduce((sum, part) => sum + part.weight, 0);
      const idsMatch =
        shares.length === parts.length &&
        shares.every((row, i) => row.userId === parts[i].userId);
      const sum = shares.reduce((acc, row) => acc + row.amountPaise, 0);
      const eachValid = shares.every((row, i) => {
        const exact = parts[i]
          ? (total * parts[i].weight) / weightSum
          : Number.NaN;
        return (
          Number.isInteger(row.amountPaise) &&
          row.amountPaise >= 0 &&
          Math.abs(row.amountPaise - exact) < 1
        );
      });

      if (!idsMatch || sum !== total || !eachValid) {
        failures.push({
          caseIndex,
          total,
          parts,
          shares,
          sum,
          idsMatch,
          eachValid,
        });
      }
    }

    expect(failures).toEqual([]);
  });
});
