/* eslint-disable react-refresh/only-export-components */
import {
  allocate,
  formatPaise,
  parsePercent,
  parseRupees,
} from '../lib/money.js';
import MoneyInput from './MoneyInput.jsx';

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

function formatBasisPoints(bp) {
  if (bp % 100 === 0) return String(bp / 100);
  return (bp / 100).toFixed(2);
}

// Pure preview of the split, shared by SplitEditor's rendering and
// ExpenseForm's submit button/payload so both agree with the server.
export function computeSplitPreview({
  splitType,
  amountPaise,
  participants = [],
  values = {},
}) {
  const hasAmount = Number.isInteger(amountPaise) && amountPaise > 0;
  const errors = {};
  const parsedValues = {};
  let remainingPaise = null;
  let remainingBp = 0;
  let hasEmptyOrZero = false;

  if (splitType === 'exact') {
    let sum = 0;
    for (const participant of participants) {
      const raw = String(values?.[participant.id] ?? '').trim();
      if (raw === '') {
        parsedValues[participant.id] = 0;
        hasEmptyOrZero = true;
        continue;
      }
      try {
        const paise = parseRupees(raw);
        parsedValues[participant.id] = paise;
        sum += paise;
      } catch (parseError) {
        errors[participant.id] = parseError.message;
        parsedValues[participant.id] = 0;
      }
    }
    remainingPaise = hasAmount ? amountPaise - sum : null;
  } else if (splitType === 'percentage') {
    let sum = 0;
    for (const participant of participants) {
      const raw = String(values?.[participant.id] ?? '').trim();
      if (raw === '') {
        parsedValues[participant.id] = 0;
        hasEmptyOrZero = true;
        continue;
      }
      try {
        const bp = parsePercent(raw);
        parsedValues[participant.id] = bp;
        sum += bp;
      } catch (parseError) {
        errors[participant.id] = parseError.message;
        parsedValues[participant.id] = 0;
      }
    }
    remainingBp = 10000 - sum;
  }

  const hasParticipantError = Object.keys(errors).length > 0;
  let shares = [];
  let valid = false;

  if (participants.length > 0) {
    if (splitType === 'equal') {
      if (hasAmount) {
        shares = allocate(
          amountPaise,
          participants.map((participant) => ({
            userId: participant.id,
            weight: 1,
          })),
        );
        valid = true;
      }
    } else if (splitType === 'exact') {
      valid =
        hasAmount &&
        !hasParticipantError &&
        !hasEmptyOrZero &&
        remainingPaise === 0;
      if (valid) {
        shares = participants.map((participant) => ({
          userId: participant.id,
          amountPaise: parsedValues[participant.id],
        }));
      }
    } else if (splitType === 'percentage') {
      valid =
        hasAmount &&
        !hasParticipantError &&
        !hasEmptyOrZero &&
        remainingBp === 0;
      if (valid) {
        shares = allocate(
          amountPaise,
          participants.map((participant) => ({
            userId: participant.id,
            weight: parsedValues[participant.id],
          })),
        );
      }
    }
  }

  const shareByUser = {};
  for (const share of shares) shareByUser[share.userId] = share.amountPaise;

  return {
    valid,
    shares,
    shareByUser,
    parsedValues,
    errors,
    remainingPaise,
    remainingBp,
    hasEmptyOrZero,
  };
}

export default function SplitEditor({
  splitType,
  amountPaise,
  participants = [],
  values = {},
  onValueChange,
}) {
  const preview = computeSplitPreview({
    splitType,
    amountPaise,
    participants,
    values,
  });

  if (participants.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        Select at least one participant to split the expense.
      </p>
    );
  }

  if (splitType === 'equal') {
    if (!preview.valid) {
      return (
        <p className="text-sm text-slate-600">
          Enter an amount to preview each person&apos;s share.
        </p>
      );
    }
    return (
      <ul className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        {participants.map((participant) => (
          <li
            key={participant.id}
            className="flex items-center justify-between gap-4 text-sm"
          >
            <span className="text-slate-700">{participant.name}</span>
            <span className="font-medium text-slate-900">
              {formatPaise(preview.shareByUser[participant.id] ?? 0)}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  if (splitType === 'exact') {
    const remaining = preview.remainingPaise;
    let remainingText;
    let remainingTone = 'text-slate-600';
    if (remaining === null) {
      remainingText = 'Enter the amount to see what is left to assign.';
    } else if (remaining > 0) {
      remainingText = `${formatPaise(remaining)} left to assign`;
      remainingTone = 'text-amber-700';
    } else if (remaining === 0) {
      remainingText = `${formatPaise(0)} left to assign`;
      remainingTone = 'text-emerald-700';
    } else {
      remainingText = `${formatPaise(-remaining)} over`;
      remainingTone = 'text-red-700';
    }

    return (
      <div className="space-y-3">
        {participants.map((participant) => (
          <MoneyInput
            key={participant.id}
            id={`split-exact-${participant.id}`}
            label={`${participant.name} amount (₹)`}
            value={values[participant.id] ?? ''}
            onChange={(next) => onValueChange?.(participant.id, next)}
          />
        ))}
        <p
          aria-live="polite"
          className={`text-sm font-medium ${remainingTone}`}
        >
          {remainingText}
        </p>
        {remaining === 0 && preview.hasEmptyOrZero && (
          <p className="text-sm text-red-600">
            Enter an amount greater than ₹0 for each participant.
          </p>
        )}
      </div>
    );
  }

  if (splitType === 'percentage') {
    const remainingBp = preview.remainingBp;
    let remainingText;
    let remainingTone = 'text-slate-600';
    if (remainingBp > 0) {
      remainingText = `${formatBasisPoints(remainingBp)}% left`;
      remainingTone = 'text-amber-700';
    } else if (remainingBp === 0) {
      remainingText = '0% left';
      remainingTone = 'text-emerald-700';
    } else {
      remainingText = `${formatBasisPoints(-remainingBp)}% over`;
      remainingTone = 'text-red-700';
    }

    return (
      <div className="space-y-3">
        {participants.map((participant) => {
          const inputId = `split-percent-${participant.id}`;
          const error = preview.errors[participant.id];
          const share = preview.shareByUser[participant.id];
          return (
            <div
              key={participant.id}
              className="grid gap-1 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-4"
            >
              <div>
                <label
                  htmlFor={inputId}
                  className="block text-sm font-medium text-slate-700"
                >
                  {participant.name} percentage (%)
                </label>
                <input
                  id={inputId}
                  name={inputId}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={values[participant.id] ?? ''}
                  onChange={(event) =>
                    onValueChange?.(participant.id, event.target.value)
                  }
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${inputId}-error` : undefined}
                  className={INPUT_CLASSES}
                />
                {error && (
                  <p
                    id={`${inputId}-error`}
                    className="mt-1 text-sm text-red-600"
                  >
                    {error}
                  </p>
                )}
              </div>
              <p className="text-sm text-slate-600">
                Share:{' '}
                <span className="font-medium text-slate-900">
                  {share !== undefined ? formatPaise(share) : '—'}
                </span>
              </p>
            </div>
          );
        })}
        <p
          aria-live="polite"
          className={`text-sm font-medium ${remainingTone}`}
        >
          {remainingText}
        </p>
        {remainingBp === 0 && preview.hasEmptyOrZero && (
          <p className="text-sm text-red-600">
            Enter a percentage greater than 0 for each participant.
          </p>
        )}
      </div>
    );
  }

  return null;
}
