import { formatPaise } from '../lib/money.js';
import EmptyState from './EmptyState.jsx';

export default function BalanceList({ members = [] }) {
  if (members.length === 0) {
    return <EmptyState description="No members yet." />;
  }
  const sorted = [...members].sort((a, b) => b.netPaise - a.netPaise);

  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {sorted.map((entry) => {
        const user = entry.user ?? {};
        const net = entry.netPaise ?? 0;
        let label;
        let tone;
        if (net > 0) {
          label = `is owed ${formatPaise(net)}`;
          tone = 'text-emerald-700';
        } else if (net < 0) {
          label = `owes ${formatPaise(-net)}`;
          tone = 'text-red-700';
        } else {
          label = 'settled up';
          tone = 'text-slate-600';
        }
        return (
          <li
            key={user.id ?? user.name}
            className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
          >
            <span className="font-medium text-slate-900">
              {user.name ?? 'Unknown'}
            </span>
            <span className={`font-medium ${tone}`}>{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
