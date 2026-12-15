import { useState } from 'react';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createExpense,
  deleteExpense,
  getExpense,
  getExpenseTotals,
  listExpenses,
  updateExpense,
} from '../api/expenses.js';

export function useExpenses(groupId, page = 1) {
  return useQuery({
    queryKey: ['expenses', groupId, page],
    queryFn: () => listExpenses(groupId, { page }),
    enabled: Boolean(groupId),
  });
}

export function useExpense(expenseId) {
  return useQuery({
    queryKey: ['expense', expenseId],
    queryFn: () => getExpense(expenseId),
    enabled: Boolean(expenseId),
  });
}

export function useExpenseTotals(groupId) {
  return useQuery({
    queryKey: ['expenseTotals', groupId],
    queryFn: () => getExpenseTotals(groupId),
    enabled: Boolean(groupId),
  });
}

// Loads pages 1..N with per-page query keys ['expenses', groupId, page] and
// concatenates them for the "Load more" list.
export function useExpensePages(groupId) {
  const [state, setState] = useState({ groupId, pages: 1 });
  const pages = state.groupId === groupId ? state.pages : 1;

  const queries = useQueries({
    queries: Array.from({ length: pages }, (_, index) => ({
      queryKey: ['expenses', groupId, index + 1],
      queryFn: () => listExpenses(groupId, { page: index + 1 }),
      enabled: Boolean(groupId),
    })),
  });

  const first = queries[0];
  const failed = queries.find((query) => query.isError);
  const last = queries[queries.length - 1];
  const seen = new Set();
  const items = [];
  for (const query of queries) {
    for (const item of query.data?.items ?? []) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
    }
  }
  const total = first?.data?.total ?? 0;
  const isLoading = first?.isPending ?? false;
  const isLoadingMore = pages > 1 && Boolean(last?.isPending);
  const hasMore = total > 0 && items.length < total;
  const canLoadMore = hasMore && !failed;

  return {
    items,
    total,
    isLoading,
    isLoadingMore,
    isFetching: queries.some((query) => query.isFetching),
    isError: Boolean(failed),
    error: failed?.error ?? null,
    hasMore,
    canLoadMore,
    loadMore: () => {
      if (canLoadMore && !isLoadingMore) {
        setState({ groupId, pages: pages + 1 });
      }
    },
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
}

function invalidateExpenseQueries(queryClient, groupId) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['expenses', groupId] }),
    queryClient.invalidateQueries({ queryKey: ['expenseTotals', groupId] }),
    queryClient.invalidateQueries({ queryKey: ['balances', groupId] }),
    queryClient.invalidateQueries({ queryKey: ['groups'] }),
  ]);
}

export function useCreateExpense(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => createExpense(groupId, input),
    onSuccess: () => invalidateExpenseQueries(queryClient, groupId),
  });
}

export function useUpdateExpense(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ expenseId, input }) => updateExpense(expenseId, input),
    onSuccess: (_expense, { expenseId }) =>
      Promise.all([
        invalidateExpenseQueries(queryClient, groupId),
        queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }),
      ]),
  });
}

export function useDeleteExpense(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (expenseId) => deleteExpense(expenseId),
    onSuccess: () => invalidateExpenseQueries(queryClient, groupId),
  });
}
