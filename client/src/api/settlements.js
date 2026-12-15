import api from './client.js';

export async function listSettlements(groupId, { page = 1, limit } = {}) {
  const params = { page };
  if (limit !== undefined) params.limit = limit;
  const { data } = await api.get(`/groups/${groupId}/settlements`, { params });
  return data;
}

export async function createSettlement(groupId, input) {
  const { data } = await api.post(`/groups/${groupId}/settlements`, input);
  return data;
}

export async function deleteSettlement(settlementId) {
  await api.delete(`/settlements/${settlementId}`);
}
