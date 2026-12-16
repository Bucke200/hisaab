import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  responseErrorInterceptor: null,
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      interceptors: {
        request: { use: vi.fn() },
        response: {
          use: vi.fn((_onFulfilled, onRejected) => {
            mocks.responseErrorInterceptor = onRejected;
          }),
        },
      },
    })),
  },
}));

import { ApiClientError, setUnauthorizedHandler } from './client.js';

function unauthorizedRejection(url) {
  return {
    response: {
      status: 401,
      data: {
        error: { code: 'AUTH_REQUIRED', message: 'Authentication is required' },
      },
    },
    config: { url },
  };
}

describe('api client 401 handling', () => {
  let unauthorizedHandler;
  let restoreHandler;

  beforeEach(() => {
    unauthorizedHandler = vi.fn();
    restoreHandler = setUnauthorizedHandler(unauthorizedHandler);
  });

  afterEach(() => {
    restoreHandler();
  });

  it.each(['/auth/login', '/auth/register', '/auth/me', '/auth/logout'])(
    'does not invoke the unauthorized handler for %s',
    async (url) => {
      await expect(
        mocks.responseErrorInterceptor(unauthorizedRejection(url)),
      ).rejects.toBeInstanceOf(ApiClientError);
      expect(unauthorizedHandler).not.toHaveBeenCalled();
    },
  );

  it('invokes the unauthorized handler for a protected path', async () => {
    await expect(
      mocks.responseErrorInterceptor(unauthorizedRejection('/groups')),
    ).rejects.toMatchObject({ status: 401, code: 'AUTH_REQUIRED' });
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);
  });
});
