import { useState } from 'react';
import { useDeleteExpense, useExpensePages } from '../hooks/useExpenses.js';
import { formatPaise } from '../lib/money.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import EmptyState from './EmptyState.jsx';
import ErrorCard from './ErrorCard.jsx';
import ExpenseRow from './ExpenseRow.jsx';
import Spinner from './Spinner.jsx';

function ExpenseListSkeleton() {
  return (
    <div className="space-y-3">
      <span className="sr-only">Loading expenses</span>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function ExpenseList({ groupId, currentUserId, onToast }) {
  const {
    items,
    total,
    isLoading,
    isLoadingMore,
    isError,
    error,
    canLoadMore,
    loadMore,
    refetch,
  } = useExpensePages(groupId);
  const deleteMutation = useDeleteExpense(groupId);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteMutation.mutateAsync(pendingDelete.id);
      onToast?.('Expense deleted');
      setPendingDelete(null);
    } catch (deleteError) {
      onToast?.(
        deleteError?.message ||
          'Could not delete the expense. Please try again.',
        'error',
      );
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  if (isLoading) return <ExpenseListSkeleton />;
  if (isError && items.length === 0) {
    return <ErrorCard error={error} onRetry={refetch} />;
  }
  if (items.length === 0) {
    return <EmptyState description="No expenses yet. Add the first one." />;
  }

  const deleteMessage = pendingDelete
    ? `Delete '${pendingDelete.description}' (${formatPaise(pendingDelete.amountPaise)})? Balances will update.`
    : undefined;

  return (
    <div>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {items.map((expense) => (
          <ExpenseRow
            key={expense.id}
            groupId={groupId}
            expense={expense}
            currentUserId={currentUserId}
            onDelete={setPendingDelete}
          />
        ))}
      </ul>

      {isError && (
        <ErrorCard error={error} onRetry={refetch} className="mt-3" />
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Showing {items.length} of {total}
        </p>
        {canLoadMore && (
          <button
            type="button"
            onClick={loadMore}
            disabled={isLoadingMore}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoadingMore && (
              <Spinner label="Loading more expenses" className="mr-2 h-4 w-4" />
            )}
            Load more
          </button>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete expense?"
        message={deleteMessage}
        confirmLabel="Delete"
        pending={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
