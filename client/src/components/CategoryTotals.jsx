import { CATEGORY_LABELS } from '../api/expenses.js';
import { useExpenseTotals } from '../hooks/useExpenses.js';
import { formatPaise } from '../lib/money.js';
import ErrorCard from './ErrorCard.jsx';

function CategoryTotalsSkeleton() {
  return (
    <div className="space-y-2">
      <span className="sr-only">Loading category totals</span>
      {[0, 1].map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-10 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

function labelForCategory(category) {
  if (category === null || category === undefined) return 'Uncategorised';
  return CATEGORY_LABELS[category] ?? category;
}

export default function CategoryTotals({ groupId }) {
  const { data, isPending, isError, error, refetch } =
    useExpenseTotals(groupId);
  const showError = isError && !data;

  if (!isPending && data && (data.count ?? 0) === 0) {
    return null;
  }

  const buckets = data?.categories ?? [];

  return (
    <section aria-labelledby="category-totals-heading">
      <h2
        id="category-totals-heading"
        className="text-base font-semibold text-slate-900"
      >
        Spending by category
      </h2>
      <div className="mt-3">
        {isPending && <CategoryTotalsSkeleton />}
        {!isPending && showError && (
          <ErrorCard error={error} onRetry={refetch} />
        )}
        {!isPending && !showError && buckets.length > 0 && (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {buckets.map((bucket) => {
              const label = labelForCategory(bucket.category);
              return (
                <li
                  key={bucket.category ?? '__uncategorised'}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{label}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {bucket.count}{' '}
                      {bucket.count === 1 ? 'expense' : 'expenses'}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-900">
                    {formatPaise(bucket.totalPaise)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
