import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import ErrorCard from '../components/ErrorCard.jsx';
import ExpenseForm from '../components/ExpenseForm.jsx';
import Spinner from '../components/Spinner.jsx';
import {
  useCreateExpense,
  useExpense,
  useUpdateExpense,
} from '../hooks/useExpenses.js';
import { useGroup } from '../hooks/useGroups.js';

export default function ExpenseFormPage({ mode }) {
  const { groupId, expenseId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const groupQuery = useGroup(groupId);
  const expenseQuery = useExpense(mode === 'edit' ? expenseId : undefined);
  const createExpense = useCreateExpense(groupId);
  const updateExpense = useUpdateExpense(groupId);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const group = groupQuery.data;
  const expense = mode === 'edit' ? expenseQuery.data : null;
  const loading =
    groupQuery.isPending || (mode === 'edit' && expenseQuery.isPending);
  const groupError = groupQuery.isError && !group ? groupQuery.error : null;
  const expenseError =
    mode === 'edit' && expenseQuery.isError && !expense
      ? expenseQuery.error
      : null;
  const fatalError = groupError ?? expenseError;

  function retry() {
    if (groupQuery.isError) groupQuery.refetch();
    if (mode === 'edit' && expenseQuery.isError) expenseQuery.refetch();
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner label="Loading expense form" />
      </div>
    );
  }

  if (fatalError) {
    return (
      <section className="space-y-4">
        <Link
          to={`/groups/${groupId}`}
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← Back to group
        </Link>
        <ErrorCard error={fatalError} onRetry={retry} />
      </section>
    );
  }

  async function handleSubmit(input) {
    if (mode === 'edit') {
      await updateExpense.mutateAsync({ expenseId, input });
    } else {
      await createExpense.mutateAsync(input);
    }
    if (!mountedRef.current) return;
    navigate(`/groups/${groupId}`, {
      state: { toast: mode === 'edit' ? 'Expense updated' : 'Expense added' },
    });
  }

  return (
    <section>
      <div className="mb-4">
        <Link
          to={`/groups/${groupId}`}
          className="text-sm font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          ← {group?.name ?? 'Back to group'}
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
          {mode === 'edit' ? 'Edit expense' : 'Add expense'}
        </h1>
      </div>

      {group && (
        <ExpenseForm
          key={expense?.id ?? 'new'}
          group={group}
          expense={expense}
          currentUserId={user?.id}
          cancelTo={`/groups/${groupId}`}
          submitLabel={mode === 'edit' ? 'Save changes' : 'Add expense'}
          onSubmit={handleSubmit}
        />
      )}
    </section>
  );
}
