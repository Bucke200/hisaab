import { describe, expect, it } from 'vitest';
import { allocate, formatPaise, parsePercent, parseRupees } from './money.js';

describe('parseRupees', () => {
  it('parses the A1 worked examples without float drift', () => {
    expect(parseRupees('19.9')).toBe(1990);
    expect(parseRupees('0.29')).toBe(29);
    expect(parseRupees('1,200')).toBe(120000);
  });

  it('strips commas and spaces and handles one decimal digit', () => {
    expect(parseRupees(' 1 200.5 ')).toBe(120050);
    expect(parseRupees('1,200.50')).toBe(120050);
    expect(parseRupees('0.01')).toBe(1);
    expect(parseRupees('9999999.99')).toBe(999999999);
  });

  it('rejects zero, negatives, letters, too many decimals and oversized input', () => {
    expect(() => parseRupees('0')).toThrow();
    expect(() => parseRupees('0.00')).toThrow();
    expect(() => parseRupees('-5')).toThrow();
    expect(() => parseRupees('abc')).toThrow();
    expect(() => parseRupees('')).toThrow();
    expect(() => parseRupees('12.')).toThrow();
    expect(() => parseRupees('10000000')).toThrow();
    expect(() => parseRupees('12.345')).toThrow('Use at most 2 decimal places');
  });
});

describe('parsePercent', () => {
  it('parses percentages into basis points', () => {
    expect(parsePercent('33.33')).toBe(3333);
    expect(parsePercent('100')).toBe(10000);
    expect(parsePercent('0.01')).toBe(1);
  });

  it('rejects out-of-range and malformed percentages', () => {
    expect(() => parsePercent('100.01')).toThrow();
    expect(() => parsePercent('0')).toThrow();
    expect(() => parsePercent('1000')).toThrow();
    expect(() => parsePercent('abc')).toThrow();
    expect(() => parsePercent('')).toThrow();
    expect(() => parsePercent('12.345')).toThrow(
      'Use at most 2 decimal places',
    );
  });
});

describe('formatPaise', () => {
  it('formats paise as en-IN INR only for display', () => {
    expect(formatPaise(123450)).toBe('₹1,234.50');
    expect(formatPaise(1990)).toBe('₹19.90');
    expect(formatPaise(0)).toBe('₹0.00');
  });
});

describe('allocate', () => {
  it('splits ₹100 equally among A, B, C (A2 worked example)', () => {
    const shares = allocate(10000, [
      { userId: 'A', weight: 1 },
      { userId: 'B', weight: 1 },
      { userId: 'C', weight: 1 },
    ]);
    expect(shares).toEqual([
      { userId: 'A', amountPaise: 3334 },
      { userId: 'B', amountPaise: 3333 },
      { userId: 'C', amountPaise: 3333 },
    ]);
  });

  it('splits ₹999.99 at 33.33 / 33.33 / 33.34 percent (A2 worked example)', () => {
    const shares = allocate(99999, [
      { userId: 'A', weight: 3333 },
      { userId: 'B', weight: 3333 },
      { userId: 'C', weight: 3334 },
    ]);
    expect(shares).toEqual([
      { userId: 'A', amountPaise: 33330 },
      { userId: 'B', amountPaise: 33330 },
      { userId: 'C', amountPaise: 33339 },
    ]);
  });

  it('is deterministic across participant order and keeps input order', () => {
    const first = allocate(10000, [
      { userId: 'c', weight: 1 },
      { userId: 'a', weight: 1 },
      { userId: 'b', weight: 1 },
    ]);
    const second = allocate(10000, [
      { userId: 'b', weight: 1 },
      { userId: 'a', weight: 1 },
      { userId: 'c', weight: 1 },
    ]);
    expect(first.map((share) => share.userId)).toEqual(['c', 'a', 'b']);
    expect(
      Object.fromEntries(first.map((s) => [s.userId, s.amountPaise])),
    ).toEqual(Object.fromEntries(second.map((s) => [s.userId, s.amountPaise])));
    expect(first).toEqual([
      { userId: 'c', amountPaise: 3333 },
      { userId: 'a', amountPaise: 3334 },
      { userId: 'b', amountPaise: 3333 },
    ]);
  });

  it('allocates 1 paisa among 3 people to the lowest id', () => {
    const shares = allocate(1, [
      { userId: 'a', weight: 1 },
      { userId: 'b', weight: 1 },
      { userId: 'c', weight: 1 },
    ]);
    expect(shares).toEqual([
      { userId: 'a', amountPaise: 1 },
      { userId: 'b', amountPaise: 0 },
      { userId: 'c', amountPaise: 0 },
    ]);
  });

  it('handles the maximum amount without overflow', () => {
    const shares = allocate(1000000000, [{ userId: 'a', weight: 10000 }]);
    expect(shares).toEqual([{ userId: 'a', amountPaise: 1000000000 }]);
  });

  it('property: 1,000 seeded cases sum exactly and stay within one paisa of exact shares', () => {
    const rand = mulberry32(20261215);
    for (let i = 0; i < 1000; i++) {
      const total = 1 + Math.floor(rand() * 1000000000);
      const count = 1 + Math.floor(rand() * 50);
      const parts = Array.from({ length: count }, (_, index) => ({
        userId: `u${String(index).padStart(2, '0')}`,
        weight: 1 + Math.floor(rand() * 10000),
      }));
      const shares = allocate(total, parts);
      expect(shares).toHaveLength(count);
      expect(shares.reduce((sum, s) => sum + s.amountPaise, 0)).toBe(total);

      const W = parts.reduce((sum, p) => sum + p.weight, 0);
      shares.forEach((share, index) => {
        const { userId, weight } = parts[index];
        expect(share.userId).toBe(userId);
        expect(Number.isInteger(share.amountPaise)).toBe(true);
        expect(share.amountPaise).toBeGreaterThanOrEqual(0);
        const floor = Math.floor((total * weight) / W);
        expect(
          share.amountPaise === floor || share.amountPaise === floor + 1,
        ).toBe(true);
        if (share.amountPaise === floor + 1) {
          const diff =
            BigInt(share.amountPaise) * BigInt(W) -
            BigInt(total) * BigInt(weight);
          expect(diff).toBeGreaterThan(0);
          expect(diff).toBeLessThan(BigInt(W));
        }
      });
    }
  });
});

function mulberry32(seed) {
  let state = seed;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
