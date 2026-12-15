import api from './client.js';

export async function listExpenses(groupId, { page = 1, limit } = {}) {
  const params = { page };
  if (limit !== undefined) params.limit = limit;
  const { data } = await api.get(`/groups/${groupId}/expenses`, { params });
  return data;
}

export async function getExpense(expenseId) {
  const { data } = await api.get(`/expenses/${expenseId}`);
  return data;
}

export async function createExpense(groupId, input) {
  const { data } = await api.post(`/groups/${groupId}/expenses`, input);
  return data;
}

export async function updateExpense(expenseId, input) {
  const { data } = await api.patch(`/expenses/${expenseId}`, input);
  return data;
}

export async function deleteExpense(expenseId) {
  await api.delete(`/expenses/${expenseId}`);
}
