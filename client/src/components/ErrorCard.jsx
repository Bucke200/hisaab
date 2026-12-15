export default function ErrorCard({
  error,
  message,
  onRetry,
  retryLabel = 'Retry',
  className = '',
}) {
  const text =
    message ??
    (typeof error === 'string' ? error : error?.message) ??
    'Something went wrong. Please try again.';
  return (
    <div
      role="alert"
      className={`rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 ${className}`.trim()}
    >
      <p className="font-medium">Something went wrong</p>
      <p className="mt-1">{text}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
