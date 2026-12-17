import { useState } from 'react';
import { useDeleteSettlement } from '../hooks/useSettlements.js';
import { formatPaise } from '../lib/money.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import EmptyState from './EmptyState.jsx';
import ErrorCard from './ErrorCard.jsx';
import Spinner from './Spinner.jsx';

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatDate(iso) {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return dateFormatter.format(parsed);
}

export default function SettlementList({
  groupId,
  settlements = [],
  total,
  isLoadingMore = false,
  canLoadMore = false,
  onLoadMore,
  error = null,
  onRetry,
  onToast,
}) {
  const deleteMutation = useDeleteSettlement(groupId);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  if (settlements.length === 0) {
    if (error) {
      return <ErrorCard error={error} onRetry={onRetry} />;
    }
    return <EmptyState description="No payments recorded yet." />;
  }

  const sorted = [...settlements].sort((a, b) => {
    const createdAtA = String(a.createdAt ?? '');
    const createdAtB = String(b.createdAt ?? '');
    if (createdAtA !== createdAtB) return createdAtA < createdAtB ? 1 : -1;
    const idA = String(a.id ?? '');
    const idB = String(b.id ?? '');
    if (idA === idB) return 0;
    return idA < idB ? 1 : -1;
  });

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteMutation.mutateAsync(pendingDelete.id);
      onToast?.('Payment deleted');
      setPendingDelete(null);
    } catch (deleteError) {
      onToast?.(
        deleteError?.message ||
          'Could not delete the payment. Please try again.',
        'error',
      );
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const deleteMessage = pendingDelete
    ? `Delete payment from ${pendingDelete.from?.name ?? 'Unknown'} to ${pendingDelete.to?.name ?? 'Unknown'} (${formatPaise(pendingDelete.amountPaise)})? Balances will update.`
    : undefined;

  return (
    <div>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {sorted.map((settlement) => {
          const fromName = settlement.from?.name ?? 'Unknown';
          const toName = settlement.to?.name ?? 'Unknown';
          return (
            <li
              key={settlement.id}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">
                  {fromName} paid {toName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatPaise(settlement.amountPaise)}
                  {settlement.createdAt
                    ? ` · ${formatDate(settlement.createdAt)}`
                    : ''}
                </p>
                {settlement.note && (
                  <p className="mt-1 break-words text-sm text-slate-600">
                    {settlement.note}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingDelete(settlement)}
                className="shrink-0 text-xs font-medium text-red-600 hover:text-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                Delete
              </button>
            </li>
          );
        })}
      </ul>

      {error && <ErrorCard error={error} onRetry={onRetry} className="mt-3" />}

      {typeof total === 'number' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Showing {settlements.length} of {total}
          </p>
          {canLoadMore && (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoadingMore && (
                <Spinner
                  label="Loading more payments"
                  className="mr-2 h-4 w-4"
                />
              )}
              Load more
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete payment?"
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
