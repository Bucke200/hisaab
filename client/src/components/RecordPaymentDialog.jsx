import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { useCreateSettlement } from '../hooks/useSettlements.js';
import { formatPaise, parseRupees } from '../lib/money.js';
import MoneyInput from './MoneyInput.jsx';
import Spinner from './Spinner.jsx';

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

function paiseToRupeeString(paise) {
  const whole = Math.floor(paise / 100);
  const remainder = paise % 100;
  if (remainder === 0) return String(whole);
  return `${whole}.${String(remainder).padStart(2, '0')}`;
}

function mapFieldErrors(error) {
  const mapped = {};
  if (Array.isArray(error?.details)) {
    for (const detail of error.details) {
      const raw = String(detail.path ?? '').replace(
        /^(body|query|params)\./,
        '',
      );
      if (!raw) continue;
      const root = raw.split('.')[0];
      const field = root === 'amountPaise' ? 'amount' : root;
      if (['from', 'to', 'amount', 'note'].includes(field) && !mapped[field]) {
        mapped[field] = detail.message;
      }
    }
  }
  return mapped;
}

export default function RecordPaymentDialog({
  open = true,
  groupId,
  suggestion,
  members = [],
  onClose,
  onRecorded,
}) {
  const mutation = useCreateSettlement(groupId);
  const [fromId, setFromId] = useState(suggestion?.from?.id ?? '');
  const [toId, setToId] = useState(suggestion?.to?.id ?? '');
  const [amountRaw, setAmountRaw] = useState(() =>
    suggestion ? paiseToRupeeString(suggestion.amountPaise ?? 0) : '',
  );
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [overpayConfirmed, setOverpayConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef(null);
  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) onClose?.();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const memberOptions = (members ?? []).map((entry) => ({
    id: entry.user?.id ?? entry.id,
    name: entry.user?.name ?? entry.name ?? 'Unknown',
    netPaise: entry.netPaise ?? 0,
  }));
  const fromMember = memberOptions.find((member) => member.id === fromId);

  let parsedAmount = null;
  let amountParseError = '';
  if (amountRaw.trim() !== '') {
    try {
      parsedAmount = parseRupees(amountRaw);
    } catch (error) {
      amountParseError = error.message;
    }
  }

  const owesPaise = fromMember ? Math.max(0, -fromMember.netPaise) : 0;
  const overpaying = Boolean(
    fromMember &&
    toId &&
    fromId !== toId &&
    parsedAmount !== null &&
    parsedAmount > owesPaise,
  );
  const newNetPaise = fromMember
    ? fromMember.netPaise + (parsedAmount ?? 0)
    : 0;
  let warningText = '';
  if (overpaying) {
    if (fromMember.netPaise < 0 && newNetPaise > 0) {
      warningText = `${formatPaise(newNetPaise)} more than ${fromMember.name} owes; ${fromMember.name}'s balance will flip to owed.`;
    } else if (fromMember.netPaise === 0) {
      warningText = `${fromMember.name} doesn't owe anything; this payment will make ${fromMember.name} owed ${formatPaise(newNetPaise)}.`;
    } else {
      warningText = `${fromMember.name} is already owed ${formatPaise(fromMember.netPaise)}; this payment increases what ${fromMember.name} is owed to ${formatPaise(newNetPaise)}.`;
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    if (!fromId) errors.from = 'Choose who is paying.';
    if (!toId) errors.to = 'Choose who receives the payment.';
    if (fromId && toId && fromId === toId) {
      errors.to = 'From and to must be different people.';
    }
    if (amountRaw.trim() === '') {
      errors.amount = 'Enter an amount in rupees.';
    } else if (amountParseError) {
      errors.amount = amountParseError;
    }
    if (note.trim().length > 120) {
      errors.note = 'Note must be 120 characters or fewer.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;
    if (overpaying && !overpayConfirmed) {
      setFormError(
        'Confirm the overpayment warning before recording this payment.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = { from: fromId, to: toId, amountPaise: parsedAmount };
      const trimmedNote = note.trim();
      if (trimmedNote) payload.note = trimmedNote;
      const settlement = await mutation.mutateAsync(payload);
      onRecorded?.(settlement);
    } catch (error) {
      const mapped = mapFieldErrors(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setFormError(
          error?.message || 'Could not record the payment. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const submitDisabled = submitting || (overpaying && !overpayConfirmed);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 px-4 py-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-payment-title"
        aria-describedby={
          [
            overpaying ? 'record-payment-warning' : null,
            formError ? 'record-payment-error' : null,
          ]
            .filter(Boolean)
            .join(' ') || undefined
        }
        className="my-auto max-h-[calc(100vh-3rem)] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="record-payment-title"
          className="text-lg font-semibold text-slate-900"
        >
          Record payment
        </h2>
        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payment-from"
                className="block text-sm font-medium text-slate-700"
              >
                From
              </label>
              <select
                id="payment-from"
                name="from"
                value={fromId}
                onChange={(event) => {
                  setFromId(event.target.value);
                  setOverpayConfirmed(false);
                  setFieldErrors((previous) => ({
                    ...previous,
                    from: undefined,
                  }));
                  setFormError('');
                }}
                aria-invalid={Boolean(fieldErrors.from)}
                aria-describedby={
                  fieldErrors.from ? 'payment-from-error' : undefined
                }
                className={INPUT_CLASSES}
              >
                <option value="">Select member</option>
                {memberOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
              {fieldErrors.from && (
                <p
                  id="payment-from-error"
                  className="mt-1 text-sm text-red-600"
                >
                  {fieldErrors.from}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="payment-to"
                className="block text-sm font-medium text-slate-700"
              >
                To
              </label>
              <select
                id="payment-to"
                name="to"
                value={toId}
                onChange={(event) => {
                  setToId(event.target.value);
                  setFieldErrors((previous) => ({
                    ...previous,
                    to: undefined,
                  }));
                  setFormError('');
                }}
                aria-invalid={Boolean(fieldErrors.to)}
                aria-describedby={
                  fieldErrors.to ? 'payment-to-error' : undefined
                }
                className={INPUT_CLASSES}
              >
                <option value="">Select member</option>
                {memberOptions.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
              {fieldErrors.to && (
                <p id="payment-to-error" className="mt-1 text-sm text-red-600">
                  {fieldErrors.to}
                </p>
              )}
            </div>
          </div>

          <MoneyInput
            id="payment-amount"
            label="Amount (₹)"
            value={amountRaw}
            onChange={(next) => {
              setAmountRaw(next);
              setOverpayConfirmed(false);
              setFieldErrors((previous) => ({
                ...previous,
                amount: undefined,
              }));
              setFormError('');
            }}
            error={fieldErrors.amount}
          />

          {overpaying && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <p id="record-payment-warning" role="alert">
                {warningText}
              </p>
              <label className="mt-2 flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={overpayConfirmed}
                  onChange={(event) => {
                    setOverpayConfirmed(event.target.checked);
                    setFormError('');
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Confirm overpayment</span>
              </label>
            </div>
          )}

          <div>
            <label
              htmlFor="payment-note"
              className="block text-sm font-medium text-slate-700"
            >
              Note (optional)
            </label>
            <input
              id="payment-note"
              name="note"
              type="text"
              autoComplete="off"
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setFieldErrors((previous) => ({
                  ...previous,
                  note: undefined,
                }));
                setFormError('');
              }}
              aria-invalid={Boolean(fieldErrors.note)}
              aria-describedby={
                fieldErrors.note ? 'payment-note-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.note && (
              <p id="payment-note-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.note}
              </p>
            )}
          </div>

          {formError && (
            <div
              id="record-payment-error"
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (!submitting) onClose?.();
              }}
              disabled={submitting}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitDisabled}
              className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && (
                <Spinner
                  label="Recording payment"
                  className="mr-2 h-4 w-4 border-white/40 border-t-white"
                />
              )}
              {submitting ? 'Recording…' : 'Record payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
