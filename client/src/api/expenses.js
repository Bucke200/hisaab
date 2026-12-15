import api from './client.js';

export const EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'stay',
  'activities',
  'shopping',
  'other',
];

export const CATEGORY_LABELS = {
  food: 'Food & drink',
  transport: 'Transport',
  stay: 'Stay',
  activities: 'Activities',
  shopping: 'Shopping',
  other: 'Other',
};

const EXPORT_FALLBACK_FILENAME = 'expenses.csv';

function headerValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    const value = headers.get(name);
    if (typeof value === 'string') return value;
  }
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && typeof value === 'string') {
      return value;
    }
  }
  return '';
}

function filenameFromDisposition(disposition) {
  if (!disposition) return EXPORT_FALLBACK_FILENAME;
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1]?.trim();
  return filename || EXPORT_FALLBACK_FILENAME;
}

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

export async function getExpenseTotals(groupId) {
  const { data } = await api.get(`/groups/${groupId}/expenses/totals`);
  return data;
}

export async function exportExpensesCsv(groupId) {
  const response = await api.get(`/groups/${groupId}/expenses/export`);
  return {
    csv: response.data ?? '',
    filename: filenameFromDisposition(
      headerValue(response.headers, 'content-disposition'),
    ),
  };
}
