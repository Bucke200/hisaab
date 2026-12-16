import { describe, expect, test } from '@jest/globals';
import { pickHeaderEntry } from '../../src/middleware/rateLimits.js';

describe('pickHeaderEntry', () => {
  test('returns the rightmost entry when hops is 1', () => {
    expect(pickHeaderEntry('203.0.113.9, 10.0.0.1', 1)).toBe('10.0.0.1');
  });

  test('returns the second-from-right entry when hops is 2', () => {
    expect(pickHeaderEntry('203.0.113.9, 10.0.0.1, 10.0.0.2', 2)).toBe(
      '10.0.0.1',
    );
  });

  test('ignores a spoofed leftmost entry', () => {
    expect(pickHeaderEntry('1.2.3.4, 203.0.113.9, 10.0.0.1', 1)).toBe(
      '10.0.0.1',
    );
    expect(pickHeaderEntry('1.2.3.4, 203.0.113.9, 10.0.0.1', 2)).toBe(
      '203.0.113.9',
    );
  });

  test('returns null for missing, empty or too few entries', () => {
    expect(pickHeaderEntry(undefined, 1)).toBeNull();
    expect(pickHeaderEntry(null, 1)).toBeNull();
    expect(pickHeaderEntry('', 1)).toBeNull();
    expect(pickHeaderEntry('   ', 1)).toBeNull();
    expect(pickHeaderEntry('203.0.113.9', 2)).toBeNull();
    expect(pickHeaderEntry('203.0.113.9, 10.0.0.1', 3)).toBeNull();
  });

  test('trims whitespace around entries and drops empty entries', () => {
    expect(pickHeaderEntry(' 203.0.113.9 , 10.0.0.1 ', 1)).toBe('10.0.0.1');
    expect(pickHeaderEntry(' 203.0.113.9 , 10.0.0.1 ', 2)).toBe('203.0.113.9');
    expect(pickHeaderEntry('203.0.113.9, , 10.0.0.1', 2)).toBe('203.0.113.9');
    expect(pickHeaderEntry('203.0.113.9, 10.0.0.1,', 1)).toBe('10.0.0.1');
  });

  test('handles a single-value header', () => {
    expect(pickHeaderEntry('203.0.113.9', 1)).toBe('203.0.113.9');
    expect(pickHeaderEntry(' 203.0.113.9 ', 1)).toBe('203.0.113.9');
  });

  test('returns null for invalid hop counts', () => {
    expect(pickHeaderEntry('203.0.113.9', 0)).toBeNull();
    expect(pickHeaderEntry('203.0.113.9', 1.5)).toBeNull();
  });
});
