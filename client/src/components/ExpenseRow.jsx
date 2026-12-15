import { Link } from 'react-router-dom';
import { CATEGORY_LABELS } from '../api/expenses.js';
import { formatPaise } from '../lib/money.js';

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDate(iso) {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return dateFormatter.format(parsed);
}

export default function ExpenseRow({
  groupId,
  expense,
  currentUserId,
  onDelete,
}) {
  const myShare = (expense.splits ?? [])
    .filter((split) => (split.user?.id ?? split.user) === currentUserId)
    .reduce((sum, split) => sum + (split.amountPaise ?? 0), 0);
  const payerName = expense.paidBy?.name ?? 'Unknown';
  const editedBy = expense.updatedBy?.name;
  const categoryLabel = expense.category
    ? (CATEGORY_LABELS[expense.category] ?? expense.category)
    : null;

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-slate-900">
            {expense.description}
          </p>
          {categoryLabel && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
              {categoryLabel}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {formatDate(expense.date)} · Paid by {payerName} · Your share{' '}
          {formatPaise(myShare)}
        </p>
        {editedBy && (
          <p className="mt-0.5 text-xs text-slate-500">edited by {editedBy}</p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <p className="text-sm font-semibold text-slate-900">
          {formatPaise(expense.amountPaise)}
        </p>
        <div className="flex items-center gap-3">
          <Link
            to={`/groups/${groupId}/expenses/${expense.id}/edit`}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Edit
          </Link>
          <button
            type="button"
            onClick={() => onDelete?.(expense)}
            className="text-xs font-medium text-red-600 hover:text-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}
