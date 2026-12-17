import { useState } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  createSettlement,
  deleteSettlement,
  listSettlements,
} from '../api/settlements.js';

// Loads pages 1..N with per-page query keys ['settlements', groupId, page] and
// concatenates them for the "Load more" list.
export function useSettlementPages(groupId) {
  const [state, setState] = useState({ groupId, pages: 1 });
  const pages = state.groupId === groupId ? state.pages : 1;

  const queries = useQueries({
    queries: Array.from({ length: pages }, (_, index) => ({
      queryKey: ['settlements', groupId, index + 1],
      queryFn: () => listSettlements(groupId, { page: index + 1, limit: 50 }),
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

function invalidateSettlementQueries(queryClient, groupId) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['settlements', groupId] }),
    queryClient.invalidateQueries({ queryKey: ['balances', groupId] }),
    queryClient.invalidateQueries({ queryKey: ['groups'] }),
  ]);
}

export function useCreateSettlement(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => createSettlement(groupId, input),
    onSuccess: () => invalidateSettlementQueries(queryClient, groupId),
  });
}

export function useDeleteSettlement(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settlementId) => deleteSettlement(settlementId),
    onSuccess: () => invalidateSettlementQueries(queryClient, groupId),
  });
}
