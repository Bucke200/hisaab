import { useCallback, useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import AddMemberForm from '../components/AddMemberForm.jsx';
import BalanceList from '../components/BalanceList.jsx';
import ErrorCard from '../components/ErrorCard.jsx';
import ExpenseList from '../components/ExpenseList.jsx';
import MemberList from '../components/MemberList.jsx';
import RecordPaymentDialog from '../components/RecordPaymentDialog.jsx';
import SettlementList from '../components/SettlementList.jsx';
import SettleUpList from '../components/SettleUpList.jsx';
import Spinner from '../components/Spinner.jsx';
import Toast from '../components/Toast.jsx';
import { useBalances } from '../hooks/useBalances.js';
import { useGroup } from '../hooks/useGroups.js';
import { useSettlements } from '../hooks/useSettlements.js';

const TABS = [
  { key: 'expenses', label: 'Expenses' },
  { key: 'balances', label: 'Balances' },
  { key: 'members', label: 'Members' },
];

function ListSkeleton({ label, rows = 3 }) {
  return (
    <div className="space-y-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-12 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

function ExpensesTab({ groupId, currentUserId, showToast }) {
  return (
    <ExpenseList
      groupId={groupId}
      currentUserId={currentUserId}
      onToast={showToast}
    />
  );
}

function BalancesTab({ groupId, showToast }) {
  const balancesQuery = useBalances(groupId);
  const settlementsQuery = useSettlements(groupId);
  const [paymentSuggestion, setPaymentSuggestion] = useState(null);

  const balances = balancesQuery.data;
  const settlements = settlementsQuery.data?.items ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="balances-heading">
        <h2
          id="balances-heading"
          className="text-base font-semibold text-slate-900"
        >
          Balances
        </h2>
        <div className="mt-3">
          {balancesQuery.isPending && (
            <ListSkeleton label="Loading balances" rows={4} />
          )}
          {!balancesQuery.isPending && balancesQuery.isError && (
            <ErrorCard
              error={balancesQuery.error}
              onRetry={balancesQuery.refetch}
            />
          )}
          {!balancesQuery.isPending && !balancesQuery.isError && (
            <BalanceList members={balances?.members ?? []} />
          )}
        </div>
      </section>

      <div className="space-y-6">
        <section aria-labelledby="settle-up-heading">
          <h2
            id="settle-up-heading"
            className="text-base font-semibold text-slate-900"
          >
            Settle up
          </h2>
          <div className="mt-3">
            {balancesQuery.isPending && (
              <ListSkeleton label="Loading suggested payments" rows={2} />
            )}
            {!balancesQuery.isPending && balancesQuery.isError && (
              <p className="text-sm text-slate-500">
                Suggested payments appear once balances load.
              </p>
            )}
            {!balancesQuery.isPending && !balancesQuery.isError && (
              <SettleUpList
                transfers={balances?.transfers ?? []}
                onRecordPayment={setPaymentSuggestion}
              />
            )}
          </div>
        </section>

        <section aria-labelledby="settlements-heading">
          <h2
            id="settlements-heading"
            className="text-base font-semibold text-slate-900"
          >
            Recorded payments
          </h2>
          <div className="mt-3">
            {settlementsQuery.isPending && (
              <ListSkeleton label="Loading recorded payments" rows={2} />
            )}
            {!settlementsQuery.isPending && settlementsQuery.isError && (
              <ErrorCard
                error={settlementsQuery.error}
                onRetry={settlementsQuery.refetch}
              />
            )}
            {!settlementsQuery.isPending && !settlementsQuery.isError && (
              <SettlementList
                groupId={groupId}
                settlements={settlements}
                onToast={showToast}
              />
            )}
          </div>
        </section>
      </div>

      {paymentSuggestion && balances && (
        <RecordPaymentDialog
          open
          groupId={groupId}
          suggestion={paymentSuggestion}
          members={balances.members ?? []}
          onClose={() => setPaymentSuggestion(null)}
          onRecorded={() => {
            setPaymentSuggestion(null);
            showToast('Payment recorded');
          }}
        />
      )}
    </div>
  );
}

function MembersTab({ groupId, members, showToast }) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="members-heading">
        <h2
          id="members-heading"
          className="text-base font-semibold text-slate-900"
        >
          Members
        </h2>
        <div className="mt-3">
          <MemberList members={members} />
        </div>
      </section>
      <section aria-labelledby="add-member-heading">
        <h2
          id="add-member-heading"
          className="text-base font-semibold text-slate-900"
        >
          Add a member
        </h2>
        <div className="mt-3">
          <AddMemberForm
            groupId={groupId}
            onAdded={() => showToast('Member added')}
          />
        </div>
      </section>
    </div>
  );
}

export default function GroupDetail() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = location.state;
  const locationPathname = location.pathname;
  const locationSearch = location.search;
  const groupQuery = useGroup(groupId);
  const [toast, setToast] = useState(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    const message = locationState?.toast;
    if (!message) return;
    setToast({ message, tone: 'success' });
    navigate(`${locationPathname}${locationSearch}`, {
      replace: true,
      state: null,
    });
  }, [locationState, locationPathname, locationSearch, navigate]);

  const rawTab = searchParams.get('tab');
  const tab = TABS.some((item) => item.key === rawTab) ? rawTab : 'expenses';

  if (groupQuery.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner label="Loading group" />
      </div>
    );
  }

  if (groupQuery.isError) {
    return (
      <section className="space-y-4">
        <Link
          to="/"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← My groups
        </Link>
        <ErrorCard error={groupQuery.error} onRetry={groupQuery.refetch} />
      </section>
    );
  }

  const group = groupQuery.data;
  const members = Array.isArray(group?.members) ? group.members : [];

  return (
    <section>
      <Link
        to="/"
        className="text-sm font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        ← My groups
      </Link>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            {group.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </p>
        </div>
        {tab === 'expenses' && (
          <Link
            to={`/groups/${groupId}/expenses/new`}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Add expense
          </Link>
        )}
      </div>

      <nav
        aria-label="Group sections"
        className="mt-4 flex gap-1 border-b border-slate-200"
      >
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Link
              key={item.key}
              to={`/groups/${groupId}?tab=${item.key}`}
              aria-current={active ? 'page' : undefined}
              className={`border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                active
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6">
        {tab === 'expenses' && (
          <ExpensesTab
            groupId={groupId}
            currentUserId={user?.id}
            showToast={showToast}
          />
        )}
        {tab === 'balances' && (
          <BalancesTab groupId={groupId} showToast={showToast} />
        )}
        {tab === 'members' && (
          <MembersTab
            groupId={groupId}
            members={members}
            showToast={showToast}
          />
        )}
      </div>

      <Toast
        message={toast?.message}
        tone={toast?.tone}
        onDismiss={dismissToast}
      />
    </section>
  );
}
