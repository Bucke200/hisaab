import { useCallback, useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { exportExpensesCsv } from '../api/expenses.js';
import AddMemberForm from '../components/AddMemberForm.jsx';
import BalanceList from '../components/BalanceList.jsx';
import CategoryTotals from '../components/CategoryTotals.jsx';
import ErrorCard from '../components/ErrorCard.jsx';
import ExpenseList from '../components/ExpenseList.jsx';
import MemberList from '../components/MemberList.jsx';
import RecordPaymentDialog from '../components/RecordPaymentDialog.jsx';
import SettlementList from '../components/SettlementList.jsx';
import SettleUpList from '../components/SettleUpList.jsx';
import Spinner from '../components/Spinner.jsx';
import Toast from '../components/Toast.jsx';
import { useBalances } from '../hooks/useBalances.js';
import { useGroup, useRemoveMember } from '../hooks/useGroups.js';
import { useSettlementPages } from '../hooks/useSettlements.js';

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

function ExportCsvButton({ groupId, onToast }) {
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const { csv, filename } = await exportExpensesCsv(groupId);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      onToast?.(
        error?.message || 'Could not export expenses. Please try again.',
        'error',
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={exporting}
      className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {exporting && (
        <Spinner label="Exporting expenses" className="mr-2 h-4 w-4" />
      )}
      {exporting ? 'Exporting…' : 'Export CSV'}
    </button>
  );
}

function ExpensesTab({ groupId, currentUserId, showToast }) {
  return (
    <div className="space-y-6">
      <CategoryTotals groupId={groupId} />
      <ExpenseList
        groupId={groupId}
        currentUserId={currentUserId}
        onToast={showToast}
      />
    </div>
  );
}

function BalancesTab({ groupId, showToast }) {
  const balancesQuery = useBalances(groupId);
  const settlementsQuery = useSettlementPages(groupId);
  const [paymentSuggestion, setPaymentSuggestion] = useState(null);

  const balances = balancesQuery.data;
  const settlements = settlementsQuery.items;
  const balancesError = balancesQuery.isError && !balances;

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
          {!balancesQuery.isPending && balancesError && (
            <ErrorCard
              error={balancesQuery.error}
              onRetry={balancesQuery.refetch}
            />
          )}
          {!balancesQuery.isPending && !balancesError && (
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
            {!balancesQuery.isPending && balancesError && (
              <p className="text-sm text-slate-500">
                Suggested payments appear once balances load.
              </p>
            )}
            {!balancesQuery.isPending && !balancesError && (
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
            {settlementsQuery.isLoading && (
              <ListSkeleton label="Loading recorded payments" rows={2} />
            )}
            {!settlementsQuery.isLoading &&
              settlementsQuery.isError &&
              settlements.length === 0 && (
                <ErrorCard
                  error={settlementsQuery.error}
                  onRetry={settlementsQuery.refetch}
                />
              )}
            {!settlementsQuery.isLoading &&
              (settlements.length > 0 || !settlementsQuery.isError) && (
                <SettlementList
                  groupId={groupId}
                  settlements={settlements}
                  total={settlementsQuery.total}
                  isLoadingMore={settlementsQuery.isLoadingMore}
                  canLoadMore={settlementsQuery.canLoadMore}
                  onLoadMore={settlementsQuery.loadMore}
                  error={
                    settlementsQuery.isError ? settlementsQuery.error : null
                  }
                  onRetry={settlementsQuery.refetch}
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

function MembersTab({
  groupId,
  members,
  createdById,
  currentUserId,
  showToast,
}) {
  const navigate = useNavigate();
  const balancesQuery = useBalances(groupId);
  const removeMember = useRemoveMember(groupId);
  const nets = {};
  for (const entry of balancesQuery.data?.members ?? []) {
    const id = entry.user?.id ?? entry.user;
    if (id) nets[id] = entry.netPaise;
  }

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
          <MemberList
            members={members}
            createdById={createdById}
            currentUserId={currentUserId}
            nets={nets}
            balancesPending={balancesQuery.isPending}
            balancesError={balancesQuery.isError && !balancesQuery.data}
            removeMember={removeMember}
            onToast={showToast}
            onSelfRemoved={() => navigate('/')}
          />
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

  const group = groupQuery.data;
  if (groupQuery.isError && !group) {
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
  if (!group) return null;

  const members = Array.isArray(group.members) ? group.members : [];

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
          <div className="flex flex-wrap items-center gap-2">
            <ExportCsvButton groupId={groupId} onToast={showToast} />
            <Link
              to={`/groups/${groupId}/expenses/new`}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Add expense
            </Link>
          </div>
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
            createdById={group?.createdBy?.id ?? group?.createdBy}
            currentUserId={user?.id}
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
