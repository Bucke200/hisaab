import { Link } from 'react-router-dom';
import { formatPaise } from '../lib/money.js';

export default function GroupCard({ group }) {
  const net = group.myNetPaise ?? 0;
  const memberCount = group.memberCount ?? 0;
  let netText;
  let netTone;
  if (net > 0) {
    netText = `You are owed ${formatPaise(net)}`;
    netTone = 'text-emerald-700';
  } else if (net < 0) {
    netText = `You owe ${formatPaise(-net)}`;
    netTone = 'text-red-700';
  } else {
    netText = 'Settled up';
    netTone = 'text-slate-600';
  }

  return (
    <Link
      to={`/groups/${group.id}`}
      className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-base font-semibold text-slate-900">
          {group.name}
        </h2>
        <span className="shrink-0 text-xs text-slate-500">
          {memberCount} {memberCount === 1 ? 'member' : 'members'}
        </span>
      </div>
      <p className={`mt-2 text-sm font-medium ${netTone}`}>{netText}</p>
    </Link>
  );
}
