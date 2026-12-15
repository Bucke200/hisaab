import api from './client.js';

export async function getBalances(groupId) {
  const { data } = await api.get(`/groups/${groupId}/balances`);
  return data;
}
