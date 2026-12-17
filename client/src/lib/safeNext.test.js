import { describe, expect, it } from 'vitest';
import { safeNext } from './safeNext.js';

describe('safeNext', () => {
  it('keeps in-app paths with query strings and hashes', () => {
    expect(safeNext('/')).toBe('/');
    expect(safeNext('/groups/abc')).toBe('/groups/abc');
    expect(safeNext('/groups/abc?tab=balances#x')).toBe(
      '/groups/abc?tab=balances#x',
    );
  });

  it.each([
    '//evil.com',
    '/\\evil.com',
    '/%5Cevil.com',
    '/%09/evil.com',
    'https://evil.com',
    'evil.com',
    '',
    '/bad\npath',
    '/bad\u0000path',
    '/bad\u007fpath',
  ])('falls back to / for unsafe redirect %j', (value) => {
    expect(safeNext(value)).toBe('/');
  });

  it('falls back to / for non-string values', () => {
    expect(safeNext(null)).toBe('/');
    expect(safeNext(undefined)).toBe('/');
    expect(safeNext(123)).toBe('/');
    expect(safeNext({ next: '/groups/abc' })).toBe('/');
  });
});
