import { formatPaise } from '../lib/money.js';
import EmptyState from './EmptyState.jsx';

export default function SettleUpList({ transfers = [], onRecordPayment }) {
  if (transfers.length === 0) {
    return <EmptyState description="Everyone is settled up." />;
  }

  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {transfers.map((transfer) => {
        const from = transfer.from ?? {};
        const to = transfer.to ?? {};
        const key = `${from.id}-${to.id}-${transfer.amountPaise}`;
        return (
          <li
            key={key}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <p className="text-sm text-slate-900">
              {from.name} pays {to.name}{' '}
              <span className="font-semibold">
                {formatPaise(transfer.amountPaise)}
              </span>
            </p>
            <button
              type="button"
              onClick={() => onRecordPayment?.(transfer)}
              aria-label={`Record payment: ${from.name} pays ${to.name} ${formatPaise(transfer.amountPaise)}`}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Record payment
            </button>
          </li>
        );
      })}
    </ul>
  );
}
