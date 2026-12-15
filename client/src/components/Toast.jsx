import { useEffect } from 'react';

const TONE_CLASSES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  error: 'border-red-200 bg-red-50 text-red-700',
  info: 'border-slate-200 bg-white text-slate-700',
};

export default function Toast({
  message,
  tone = 'success',
  onDismiss,
  duration = 4000,
}) {
  useEffect(() => {
    if (!message || !onDismiss || !duration) return undefined;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [message, onDismiss, duration]);

  if (!message) return null;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg sm:left-auto sm:right-6 ${
        TONE_CLASSES[tone] ?? TONE_CLASSES.info
      }`}
    >
      <span className="min-w-0 break-words">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 rounded px-1 text-base leading-none opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
        >
          ×
        </button>
      )}
    </div>
  );
}
