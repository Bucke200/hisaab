import { describe, expect, test } from '@jest/globals';
import {
  formatPaise,
  parsePercent,
  parseRupees,
} from '../../src/domain/money.js';

describe('parseRupees', () => {
  test.each([
    ['19.9', 1990],
    ['0.29', 29],
    ['1,200', 120000],
    ['9999999.99', 999999999],
  ])('parses %s to %i paise (A1 example)', (input, expected) => {
    expect(parseRupees(input)).toBe(expected);
  });

  test('strips spaces as well as commas', () => {
    expect(parseRupees('  1 200 ')).toBe(120000);
  });

  test.each(['0', '0.00', '-5', '12.345', 'abc', '10000000', '.5', '1.', ''])(
    'rejects %p',
    (input) => {
      expect(() => parseRupees(input)).toThrow(Error);
    },
  );

  test('rejects a non-string input', () => {
    expect(() => parseRupees(1200)).toThrow(Error);
  });
});

describe('parsePercent', () => {
  test.each([
    ['33.33', 3333],
    ['100', 10000],
    ['0.01', 1],
    ['1', 100],
    ['50.5', 5050],
  ])('parses %s to %i basis points (A1 example)', (input, expected) => {
    expect(parsePercent(input)).toBe(expected);
  });

  test('strips commas and spaces the same way as parseRupees', () => {
    expect(parsePercent(' 1,00 ')).toBe(10000);
  });

  test.each(['0', '0.00', '100.01', '999', '-1', '12.345', 'abc', ''])(
    'rejects %p',
    (input) => {
      expect(() => parsePercent(input)).toThrow(Error);
    },
  );

  test('rejects a non-string input', () => {
    expect(() => parsePercent(33)).toThrow(Error);
  });
});

describe('formatPaise', () => {
  test('formats paise as en-IN INR currency (A1 display example)', () => {
    expect(formatPaise(123450)).toBe('₹1,234.50');
    expect(formatPaise(150000)).toBe('₹1,500.00');
    expect(formatPaise(145000)).toBe('₹1,450.00');
    expect(formatPaise(5000)).toBe('₹50.00');
    expect(formatPaise(1990)).toBe('₹19.90');
    expect(formatPaise(0)).toBe('₹0.00');
  });

  test('uses Indian digit grouping and negative values', () => {
    expect(formatPaise(12345678)).toBe('₹1,23,456.78');
    expect(formatPaise(-20000)).toBe('-₹200.00');
  });
});

describe('A3 exact split examples', () => {
  test('passing split totals ₹1,500 exactly', () => {
    const total = parseRupees('1,500');
    const a = parseRupees('700');
    const b = parseRupees('500');
    const c = parseRupees('300');

    expect(total).toBe(150000);
    expect(a).toBe(70000);
    expect(b).toBe(50000);
    expect(c).toBe(30000);
    expect(a + b).toBe(120000);
    expect(a + b + c).toBe(150000);
  });

  test('failing split is ₹50.00 short and formats the response message', () => {
    const total = parseRupees('1,500');
    const actual = parseRupees('700') + parseRupees('500') + parseRupees('250');

    expect(actual).toBe(145000);
    const shortfall = total - actual;
    expect(shortfall).toBe(5000);
    expect(
      `Split amounts add up to ${formatPaise(actual)} but the expense is ${formatPaise(total)} (${formatPaise(shortfall)} short).`,
    ).toBe(
      'Split amounts add up to ₹1,450.00 but the expense is ₹1,500.00 (₹50.00 short).',
    );
  });
});
