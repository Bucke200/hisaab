import { useState } from 'react';
import { formatPaise } from '../lib/money.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import EmptyState from './EmptyState.jsx';

function balanceHint(netPaise) {
  if (netPaise > 0) {
    return `Is owed ${formatPaise(netPaise)}; settle up before removing.`;
  }
  if (netPaise < 0) {
    return `Owes ${formatPaise(-netPaise)}; settle up before removing.`;
  }
  return '';
}

export default function MemberList({
  members = [],
  createdById,
  currentUserId,
  nets = {},
  balancesPending = false,
  balancesError = false,
  removeMember,
  onToast,
  onSelfRemoved,
}) {
  const [pendingRemove, setPendingRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  if (members.length === 0) {
    return <EmptyState description="No members yet." />;
  }

  function removalHint(member, netPaise) {
    if (String(member.id) === String(createdById)) {
      return 'The group creator cannot be removed.';
    }
    if (balancesPending) return 'Checking balances…';
    if (balancesError) {
      return 'Balances are unavailable, so members cannot be removed right now.';
    }
    if (netPaise === null) {
      return 'Balance is unavailable, so this member cannot be removed.';
    }
    return balanceHint(netPaise);
  }

  async function handleConfirmRemove() {
    if (!pendingRemove || removing) return;
    setRemoving(true);
    try {
      await removeMember?.mutateAsync(pendingRemove.id);
      const removedSelf = pendingRemove.id === currentUserId;
      setPendingRemove(null);
      if (removedSelf) {
        onSelfRemoved?.();
      } else {
        onToast?.('Member removed');
      }
    } catch (removeError) {
      setPendingRemove(null);
      onToast?.(
        removeError?.message ||
          'Could not remove the member. Please try again.',
        'error',
      );
    } finally {
      setRemoving(false);
    }
  }

  const pendingIsSelf = pendingRemove && pendingRemove.id === currentUserId;
  const confirmMessage = pendingRemove
    ? `Remove ${pendingRemove.name}${pendingIsSelf ? ' (you)' : ''} from the group? Their past expenses and payments will stay.`
    : undefined;

  return (
    <div>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {members.map((member) => {
          const isCreator = String(member.id) === String(createdById);
          const hasNet = Object.prototype.hasOwnProperty.call(nets, member.id);
          const netPaise = hasNet ? nets[member.id] : null;
          const balancesReady = !balancesPending && !balancesError;
          const canRemove =
            !isCreator && balancesReady && hasNet && netPaise === 0;
          const hint = removalHint(member, netPaise);
          const hintId = `member-remove-hint-${member.id}`;
          return (
            <li
              key={member.id}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-900">
                    {member.name}
                  </span>
                  {isCreator && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                      Creator
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-slate-600">{member.email}</p>
                {hint && (
                  <p id={hintId} className="mt-1 text-xs text-slate-500">
                    {hint}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingRemove(member)}
                disabled={!canRemove}
                aria-describedby={hint ? hintId : undefined}
                className="shrink-0 text-xs font-medium text-red-600 hover:text-red-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:text-slate-400"
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={Boolean(pendingRemove)}
        title="Remove member?"
        message={confirmMessage}
        confirmLabel="Remove"
        pending={removing}
        onCancel={() => {
          if (!removing) setPendingRemove(null);
        }}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
