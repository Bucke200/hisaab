import { parseRupees } from '../lib/money.js';

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

export default function MoneyInput({
  id,
  label,
  value = '',
  onChange,
  error,
  hint,
  placeholder = '0.00',
  disabled = false,
  autoFocus = false,
  className = '',
}) {
  const text = value ?? '';
  let liveError = '';
  if (text.trim() !== '') {
    try {
      parseRupees(text);
    } catch (parseError) {
      liveError = parseError.message;
    }
  }
  const shownError = error || liveError;
  const errorId = `${id}-error`;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy =
    [hintId, shownError ? errorId : undefined].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-700"
        >
          {label}
        </label>
      )}
      <input
        id={id}
        name={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => onChange?.(event.target.value)}
        aria-invalid={Boolean(shownError)}
        aria-describedby={describedBy}
        className={INPUT_CLASSES}
      />
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {shownError && (
        <p id={errorId} className="mt-1 text-sm text-red-600">
          {shownError}
        </p>
      )}
    </div>
  );
}
