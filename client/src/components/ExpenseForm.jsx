import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABELS, EXPENSE_CATEGORIES } from '../api/expenses.js';
import { parseRupees } from '../lib/money.js';
import MoneyInput from './MoneyInput.jsx';
import Spinner from './Spinner.jsx';
import SplitEditor, { computeSplitPreview } from './SplitEditor.jsx';

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

const SPLIT_TYPES = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'percentage', label: 'Percentage' },
];

function todayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function paiseToRupeeString(paise) {
  const whole = Math.floor(paise / 100);
  const remainder = paise % 100;
  if (remainder === 0) return String(whole);
  return `${whole}.${String(remainder).padStart(2, '0')}`;
}

function basisPointsToPercentString(bp) {
  const whole = Math.floor(bp / 100);
  const remainder = bp % 100;
  if (remainder === 0) return String(whole);
  return `${whole}.${String(remainder).padStart(2, '0')}`;
}

function buildInitialState(group, expense, currentUserId) {
  const members = Array.isArray(group?.members) ? group.members : [];
  const memberIds = members.map((member) => member.id);
  if (!expense) {
    return {
      description: '',
      amountRaw: '',
      category: '',
      paidBy: memberIds.includes(currentUserId)
        ? currentUserId
        : (memberIds[0] ?? ''),
      date: todayDateString(),
      participantIds: memberIds,
      splitType: 'equal',
      exactValues: {},
      percentValues: {},
    };
  }

  const exactValues = {};
  const percentValues = {};
  const selectedIds = [];
  for (const split of expense.splits ?? []) {
    const userId = split.user?.id ?? split.user;
    if (!userId) continue;
    if (!selectedIds.includes(userId)) selectedIds.push(userId);
    if (split.input === null || split.input === undefined) continue;
    if (expense.splitType === 'exact') {
      exactValues[userId] = paiseToRupeeString(split.input);
    } else if (expense.splitType === 'percentage') {
      percentValues[userId] = basisPointsToPercentString(split.input);
    }
  }
  const participantIds = memberIds.filter((id) => selectedIds.includes(id));
  const paidById = expense.paidBy?.id ?? expense.paidBy ?? currentUserId;
  const dateValue =
    typeof expense.date === 'string' && expense.date.length >= 10
      ? expense.date.slice(0, 10)
      : todayDateString();

  return {
    description: expense.description ?? '',
    amountRaw:
      expense.amountPaise !== undefined && expense.amountPaise !== null
        ? paiseToRupeeString(expense.amountPaise)
        : '',
    category: expense.category ?? '',
    paidBy: memberIds.includes(paidById) ? paidById : (memberIds[0] ?? ''),
    date: dateValue,
    participantIds,
    splitType: expense.splitType ?? 'equal',
    exactValues,
    percentValues,
  };
}

function mapServerErrors(error) {
  const mapped = {};
  if (!Array.isArray(error?.details)) return mapped;
  const knownFields = [
    'description',
    'amount',
    'category',
    'paidBy',
    'date',
    'participants',
    'split',
  ];
  for (const detail of error.details) {
    const path = String(detail.path ?? '').replace(
      /^(body|query|params)\./,
      '',
    );
    if (!path) continue;
    let field = path.split('.')[0];
    if (field === 'amountPaise') field = 'amount';
    if (field === 'splitType') field = 'split';
    if (!knownFields.includes(field)) continue;
    if (!mapped[field]) mapped[field] = detail.message;
  }
  return mapped;
}

export default function ExpenseForm({
  group,
  expense,
  currentUserId,
  onSubmit,
  cancelTo,
  submitLabel = 'Save expense',
}) {
  const members = Array.isArray(group?.members) ? group.members : [];
  const [initial] = useState(() =>
    buildInitialState(group, expense, currentUserId),
  );
  const [description, setDescription] = useState(initial.description);
  const [amountRaw, setAmountRaw] = useState(initial.amountRaw);
  const [category, setCategory] = useState(initial.category);
  const [paidBy, setPaidBy] = useState(initial.paidBy);
  const [date, setDate] = useState(initial.date);
  const [participantIds, setParticipantIds] = useState(initial.participantIds);
  const [splitType, setSplitType] = useState(initial.splitType);
  const [exactValues, setExactValues] = useState(initial.exactValues);
  const [percentValues, setPercentValues] = useState(initial.percentValues);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedParticipants = members.filter((member) =>
    participantIds.includes(member.id),
  );
  let amountPaise = null;
  if (amountRaw.trim() !== '') {
    try {
      amountPaise = parseRupees(amountRaw);
    } catch {
      amountPaise = null;
    }
  }
  const splitValues = splitType === 'exact' ? exactValues : percentValues;
  const preview = computeSplitPreview({
    splitType,
    amountPaise,
    participants: selectedParticipants,
    values: splitValues,
  });

  function clearFieldError(field) {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setFormError('');
  }

  function toggleParticipant(memberId) {
    setParticipantIds((previous) => {
      const selected = new Set(previous);
      if (selected.has(memberId)) selected.delete(memberId);
      else selected.add(memberId);
      return members
        .filter((member) => selected.has(member.id))
        .map((member) => member.id);
    });
    clearFieldError('participants');
  }

  function handleSplitValueChange(userId, value) {
    if (splitType === 'exact') {
      setExactValues((previous) => ({ ...previous, [userId]: value }));
    } else if (splitType === 'percentage') {
      setPercentValues((previous) => ({ ...previous, [userId]: value }));
    }
    clearFieldError('split');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      errors.description = 'Enter a description.';
    } else if (trimmedDescription.length > 120) {
      errors.description = 'Description must be 120 characters or fewer.';
    }

    let parsedAmount = null;
    if (amountRaw.trim() === '') {
      errors.amount = 'Enter an amount in rupees.';
    } else {
      try {
        parsedAmount = parseRupees(amountRaw);
      } catch (amountError) {
        errors.amount = amountError.message;
      }
    }

    if (!paidBy || !members.some((member) => member.id === paidBy)) {
      errors.paidBy = 'Choose who paid.';
    }
    if (!date) {
      errors.date = 'Choose a date.';
    } else if (Number.isNaN(new Date(`${date}T00:00:00.000Z`).getTime())) {
      errors.date = 'Enter a valid date.';
    }
    if (selectedParticipants.length === 0) {
      errors.participants = 'Select at least one participant.';
    }

    const submitPreview = computeSplitPreview({
      splitType,
      amountPaise: parsedAmount,
      participants: selectedParticipants,
      values: splitValues,
    });
    if (
      !submitPreview.valid &&
      !errors.amount &&
      !errors.participants &&
      splitType !== 'equal'
    ) {
      errors.split = 'Make sure the split adds up to the total.';
    }

    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    const participants = selectedParticipants.map((member) => {
      if (splitType === 'equal') return { user: member.id };
      return { user: member.id, value: submitPreview.parsedValues[member.id] };
    });
    const input = {
      description: trimmedDescription,
      amountPaise: parsedAmount,
      category: category || null,
      paidBy,
      date: new Date(`${date}T00:00:00.000Z`).toISOString(),
      splitType,
      participants,
    };

    setSubmitting(true);
    try {
      await onSubmit?.(input);
    } catch (error) {
      const mapped = mapServerErrors(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setFormError(
          error?.message || 'Could not save the expense. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div>
        <label
          htmlFor="expense-description"
          className="block text-sm font-medium text-slate-700"
        >
          Description
        </label>
        <input
          id="expense-description"
          name="description"
          type="text"
          autoComplete="off"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            clearFieldError('description');
          }}
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby={
            fieldErrors.description ? 'expense-description-error' : undefined
          }
          className={INPUT_CLASSES}
        />
        {fieldErrors.description && (
          <p
            id="expense-description-error"
            className="mt-1 text-sm text-red-600"
          >
            {fieldErrors.description}
          </p>
        )}
      </div>

      <MoneyInput
        id="expense-amount"
        label="Amount (₹)"
        value={amountRaw}
        onChange={(value) => {
          setAmountRaw(value);
          clearFieldError('amount');
        }}
        error={fieldErrors.amount}
      />

      <div>
        <label
          htmlFor="expense-category"
          className="block text-sm font-medium text-slate-700"
        >
          Category
        </label>
        <select
          id="expense-category"
          name="category"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            clearFieldError('category');
          }}
          aria-invalid={Boolean(fieldErrors.category)}
          aria-describedby={
            fieldErrors.category ? 'expense-category-error' : undefined
          }
          className={INPUT_CLASSES}
        >
          <option value="">No category</option>
          {EXPENSE_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
        {fieldErrors.category && (
          <p id="expense-category-error" className="mt-1 text-sm text-red-600">
            {fieldErrors.category}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="expense-paid-by"
            className="block text-sm font-medium text-slate-700"
          >
            Paid by
          </label>
          <select
            id="expense-paid-by"
            name="paidBy"
            value={paidBy}
            onChange={(event) => {
              setPaidBy(event.target.value);
              clearFieldError('paidBy');
            }}
            aria-invalid={Boolean(fieldErrors.paidBy)}
            aria-describedby={
              fieldErrors.paidBy ? 'expense-paid-by-error' : undefined
            }
            className={INPUT_CLASSES}
          >
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
          {fieldErrors.paidBy && (
            <p id="expense-paid-by-error" className="mt-1 text-sm text-red-600">
              {fieldErrors.paidBy}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="expense-date"
            className="block text-sm font-medium text-slate-700"
          >
            Date
          </label>
          <input
            id="expense-date"
            name="date"
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              clearFieldError('date');
            }}
            aria-invalid={Boolean(fieldErrors.date)}
            aria-describedby={
              fieldErrors.date ? 'expense-date-error' : undefined
            }
            className={INPUT_CLASSES}
          />
          {fieldErrors.date && (
            <p id="expense-date-error" className="mt-1 text-sm text-red-600">
              {fieldErrors.date}
            </p>
          )}
        </div>
      </div>

      <fieldset
        aria-describedby={
          fieldErrors.participants ? 'expense-participants-error' : undefined
        }
      >
        <legend className="text-sm font-medium text-slate-700">
          Participants
        </legend>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {members.map((member) => (
            <label
              key={member.id}
              htmlFor={`participant-${member.id}`}
              className="inline-flex items-center gap-2 text-sm text-slate-700"
            >
              <input
                id={`participant-${member.id}`}
                type="checkbox"
                checked={participantIds.includes(member.id)}
                onChange={() => toggleParticipant(member.id)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              {member.name}
            </label>
          ))}
        </div>
        {fieldErrors.participants && (
          <p
            id="expense-participants-error"
            className="mt-1 text-sm text-red-600"
          >
            {fieldErrors.participants}
          </p>
        )}
      </fieldset>

      <fieldset
        aria-describedby={fieldErrors.split ? 'expense-split-error' : undefined}
      >
        <legend className="text-sm font-medium text-slate-700">Split</legend>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {SPLIT_TYPES.map((option) => (
            <label
              key={option.value}
              htmlFor={`split-type-${option.value}`}
              className="inline-flex items-center gap-2 text-sm text-slate-700"
            >
              <input
                id={`split-type-${option.value}`}
                type="radio"
                name="splitType"
                value={option.value}
                checked={splitType === option.value}
                onChange={() => {
                  setSplitType(option.value);
                  clearFieldError('split');
                }}
                className="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <h2 className="text-sm font-medium text-slate-700">Split details</h2>
        <div className="mt-2">
          <SplitEditor
            splitType={splitType}
            amountPaise={amountPaise}
            participants={selectedParticipants}
            values={splitValues}
            onValueChange={handleSplitValueChange}
          />
        </div>
        {fieldErrors.split && (
          <p id="expense-split-error" className="mt-2 text-sm text-red-600">
            {fieldErrors.split}
          </p>
        )}
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          to={cancelTo}
          aria-disabled={submitting || undefined}
          tabIndex={submitting ? -1 : undefined}
          onClick={(event) => {
            if (submitting) event.preventDefault();
          }}
          className={`rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 ${
            submitting ? 'cursor-not-allowed opacity-60' : 'hover:bg-slate-50'
          }`}
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting || !preview.valid}
          className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && (
            <Spinner
              label="Saving expense"
              className="mr-2 h-4 w-4 border-white/40 border-t-white"
            />
          )}
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
