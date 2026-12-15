import { useQuery } from '@tanstack/react-query';
import { getBalances } from '../api/balances.js';

export function useBalances(groupId) {
  return useQuery({
    queryKey: ['balances', groupId],
    queryFn: () => getBalances(groupId),
    enabled: Boolean(groupId),
  });
}
