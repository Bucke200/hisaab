import { useCallback, useState } from 'react';
import CreateGroupDialog from '../components/CreateGroupDialog.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorCard from '../components/ErrorCard.jsx';
import GroupCard from '../components/GroupCard.jsx';
import Toast from '../components/Toast.jsx';
import { useGroups } from '../hooks/useGroups.js';

const PRIMARY_BUTTON_CLASSES =
  'rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';

function GroupsSkeleton() {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <span className="sr-only">Loading groups</span>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function Groups() {
  const groupsQuery = useGroups();
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const groups = groupsQuery.data ?? [];

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          My groups
        </h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className={PRIMARY_BUTTON_CLASSES}
        >
          Create group
        </button>
      </div>

      {groupsQuery.isPending && <GroupsSkeleton />}

      {!groupsQuery.isPending && groupsQuery.isError && (
        <ErrorCard
          error={groupsQuery.error}
          onRetry={groupsQuery.refetch}
          className="mt-4"
        />
      )}

      {!groupsQuery.isPending &&
        !groupsQuery.isError &&
        groups.length === 0 && (
          <EmptyState
            className="mt-4"
            description="No groups yet. Create one for your next trip."
            action={
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={PRIMARY_BUTTON_CLASSES}
              >
                Create group
              </button>
            }
          />
        )}

      {!groupsQuery.isPending && !groupsQuery.isError && groups.length > 0 && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {groups.map((group) => (
            <li key={group.id}>
              <GroupCard group={group} />
            </li>
          ))}
        </ul>
      )}

      {createOpen && (
        <CreateGroupDialog
          open
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            setToast({ message: 'Group created', tone: 'success' });
          }}
        />
      )}

      <Toast
        message={toast?.message}
        tone={toast?.tone}
        onDismiss={dismissToast}
      />
    </section>
  );
}
