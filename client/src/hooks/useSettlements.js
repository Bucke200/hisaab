import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSettlement,
  deleteSettlement,
  listSettlements,
} from '../api/settlements.js';

export function useSettlements(groupId) {
  return useQuery({
    queryKey: ['settlements', groupId],
    queryFn: () => listSettlements(groupId, { page: 1, limit: 50 }),
    enabled: Boolean(groupId),
  });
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
