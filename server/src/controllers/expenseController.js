import * as expenseService from '../services/expenseService.js';

export async function listExpenses(req, res) {
  const result = await expenseService.listExpenses(
    req.valid.params.groupId,
    req.valid.query,
  );
  res.status(200).json(result);
}

export async function createExpense(req, res) {
  const expense = await expenseService.createExpense(
    req.group,
    req.userId,
    req.valid.body,
  );
  res.status(201).json(expense);
}

export async function getExpense(req, res) {
  const expense = await expenseService.getExpense(
    req.valid.params.expenseId,
    req.userId,
  );
  res.status(200).json(expense);
}

export async function updateExpense(req, res) {
  const expense = await expenseService.updateExpense(
    req.valid.params.expenseId,
    req.userId,
    req.valid.body,
  );
  res.status(200).json(expense);
}

export async function deleteExpense(req, res) {
  await expenseService.deleteExpense(req.valid.params.expenseId, req.userId);
  res.status(204).end();
}

export async function getCategoryTotals(req, res) {
  const totals = await expenseService.getCategoryTotals(
    req.valid.params.groupId,
  );
  res.status(200).json(totals);
}

export async function exportExpensesCsv(req, res) {
  const { csv, filename } = await expenseService.exportExpensesCsv(req.group);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
}
