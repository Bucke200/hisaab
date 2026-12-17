export const MAX_QUERY_RETRIES = 2;

// Retry only transient failures: network errors (status 0), 5xx responses and
// 429. Other 4xx responses are permanent and should show the error directly.
export function shouldRetryQuery(failureCount, error) {
  if (failureCount >= MAX_QUERY_RETRIES) return false;
  const status = error?.status;
  if (status === 0 || status === 429) return true;
  return typeof status === 'number' && status >= 500 && status < 600;
}
