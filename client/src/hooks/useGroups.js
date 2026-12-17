import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMember,
  createGroup,
  getGroup,
  listGroups,
  removeMember,
} from '../api/groups.js';

export function useGroups() {
  return useQuery({
    queryKey: ['groups'],
    queryFn: listGroups,
  });
}

export function useGroup(groupId) {
  return useQuery({
    queryKey: ['group', groupId],
    queryFn: () => getGroup(groupId),
    enabled: Boolean(groupId),
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => createGroup(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['groups'] }),
  });
}

export function useAddMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, email }) => addMember(groupId, { email }),
    onSuccess: (_group, { groupId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['group', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['balances', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]),
  });
}

export function useRemoveMember(groupId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId) => removeMember(groupId, userId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['group', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['balances', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]),
  });
}
