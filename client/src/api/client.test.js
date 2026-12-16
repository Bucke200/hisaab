import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requestInterceptor: null,
  responseErrorInterceptor: null,
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      interceptors: {
        request: {
          use: vi.fn((onFulfilled) => {
            mocks.requestInterceptor = onFulfilled;
          }),
        },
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

describe('api client request interceptor', () => {
  it('adds the CSRF header when the config has no headers', () => {
    const config = mocks.requestInterceptor({ url: '/groups' });

    expect(config.headers['X-Requested-With']).toBe('hisaab');
  });

  it('adds the CSRF header while preserving existing headers', () => {
    const config = mocks.requestInterceptor({
      url: '/groups',
      headers: { Authorization: 'Bearer token' },
    });

    expect(config.headers).toEqual({
      Authorization: 'Bearer token',
      'X-Requested-With': 'hisaab',
    });
  });
});

describe('api client error normalization', () => {
  let unauthorizedHandler;
  let restoreHandler;

  beforeEach(() => {
    unauthorizedHandler = vi.fn();
    restoreHandler = setUnauthorizedHandler(unauthorizedHandler);
  });

  afterEach(() => {
    restoreHandler();
  });

  it('turns a missing response into NETWORK_ERROR with the exact message', async () => {
    const rejection = await mocks
      .responseErrorInterceptor({ message: 'Network Error' })
      .catch((error) => error);

    expect(rejection).toBeInstanceOf(ApiClientError);
    expect(rejection).toMatchObject({
      name: 'ApiClientError',
      status: 0,
      code: 'NETWORK_ERROR',
      message: "Can't reach the server. Check your connection and try again.",
      details: undefined,
    });
    expect(unauthorizedHandler).not.toHaveBeenCalled();
  });

  it('falls back to REQUEST_FAILED and a generic message when the payload is absent', async () => {
    await expect(
      mocks.responseErrorInterceptor({
        response: { status: 500, data: undefined },
        config: { url: '/groups' },
      }),
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 500,
      code: 'REQUEST_FAILED',
      message: 'Something went wrong. Please try again.',
      details: undefined,
    });
  });

  it('falls back when the response payload is not a JSON error object', async () => {
    await expect(
      mocks.responseErrorInterceptor({
        response: { status: 502, data: '<html>Bad Gateway</html>' },
        config: { url: '/groups' },
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: 'REQUEST_FAILED',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('uses AUTH_REQUIRED and the generic message for a 401 without a payload', async () => {
    await expect(
      mocks.responseErrorInterceptor({
        response: { status: 401, data: {} },
        config: { url: '/groups' },
      }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Something went wrong. Please try again.',
    });
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);
  });

  it('forwards the server code, message and details', async () => {
    const details = [{ path: 'participants', message: 'Invalid participant' }];

    await expect(
      mocks.responseErrorInterceptor({
        response: {
          status: 422,
          data: {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              details,
            },
          },
        },
        config: { url: '/groups/abc/expenses' },
      }),
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details,
    });
  });
});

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
