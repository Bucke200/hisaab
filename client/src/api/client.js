import axios from 'axios';

export const NETWORK_ERROR_MESSAGE =
  "Can't reach the server. Check your connection and try again.";

const AUTH_EXEMPT_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/me',
  '/auth/logout',
];

export class ApiClientError extends Error {
  constructor({ status, code, message, details }) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  const previous = unauthorizedHandler;
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = previous;
  };
}

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  config.headers['X-Requested-With'] = 'hisaab';
  return config;
});

function isAuthExempt(url) {
  if (typeof url !== 'string') return false;
  const path = url.split('?')[0].replace(/^\/api(?=\/)/, '');
  return AUTH_EXEMPT_PATHS.includes(path);
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      return Promise.reject(
        new ApiClientError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: NETWORK_ERROR_MESSAGE,
        }),
      );
    }

    const { status, data } = error.response;
    const payload = data && typeof data === 'object' ? data.error : undefined;
    const code =
      payload?.code ?? (status === 401 ? 'AUTH_REQUIRED' : 'REQUEST_FAILED');
    const message =
      payload?.message ?? 'Something went wrong. Please try again.';

    if (status === 401 && !isAuthExempt(error.config?.url)) {
      if (typeof unauthorizedHandler === 'function') unauthorizedHandler();
    }

    return Promise.reject(
      new ApiClientError({
        status,
        code,
        message,
        details: payload?.details,
      }),
    );
  },
);

export default api;
