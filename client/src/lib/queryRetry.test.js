import { describe, expect, it } from 'vitest';
import { MAX_QUERY_RETRIES, shouldRetryQuery } from './queryRetry.js';

describe('shouldRetryQuery', () => {
  it.each([0, 429, 500, 502, 503, 599])(
    'retries transient status %i up to the cap',
    (status) => {
      expect(shouldRetryQuery(0, { status })).toBe(true);
      expect(shouldRetryQuery(1, { status })).toBe(true);
      expect(shouldRetryQuery(MAX_QUERY_RETRIES, { status })).toBe(false);
      expect(shouldRetryQuery(MAX_QUERY_RETRIES + 1, { status })).toBe(false);
    },
  );

  it.each([400, 401, 403, 404, 409, 422])(
    'does not retry permanent status %i',
    (status) => {
      expect(shouldRetryQuery(0, { status })).toBe(false);
    },
  );

  it('does not retry errors without a transient status', () => {
    expect(shouldRetryQuery(0, undefined)).toBe(false);
    expect(shouldRetryQuery(0, null)).toBe(false);
    expect(shouldRetryQuery(0, new Error('boom'))).toBe(false);
    expect(shouldRetryQuery(0, { status: 200 })).toBe(false);
  });
});
