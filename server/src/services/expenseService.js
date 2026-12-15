import { allocate } from '../domain/allocate.js';
import { formatPaise } from '../domain/money.js';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';

const EXPENSE_POPULATE = [
  { path: 'paidBy', select: 'name' },
  { path: 'splits.user', select: 'name' },
  { path: 'createdBy', select: 'name' },
  { path: 'updatedBy', select: 'name' },
];

function userSummary(user) {
  return { id: String(user._id), name: user.name };
}

function serializeExpense(expense) {
  return {
    id: String(expense._id),
    group: String(expense.group),
    description: expense.description,
    amountPaise: expense.amountPaise,
    paidBy: userSummary(expense.paidBy),
    splitType: expense.splitType,
    splits: expense.splits.map((split) => ({
      user: userSummary(split.user),
      amountPaise: split.amountPaise,
      input: split.input ?? null,
    })),
    date: expense.date,
    createdBy: userSummary(expense.createdBy),
    updatedBy: expense.updatedBy ? userSummary(expense.updatedBy) : null,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  };
}

function assertMembersAreInGroup(group, paidBy, participants) {
  const memberIds = new Set(group.members.map((memberId) => String(memberId)));
  if (!memberIds.has(String(paidBy))) {
    throw new ApiError(
      422,
      'INVALID_PARTICIPANT',
      'Payer must be a member of the group',
    );
  }
  if (
    participants.some((participant) => !memberIds.has(String(participant.user)))
  ) {
    throw new ApiError(
      422,
      'INVALID_PARTICIPANT',
      'All participants must be members of the group',
    );
  }
}

function buildSplits({ splitType, amountPaise, participants }) {
  if (splitType === 'exact') {
    const actualPaise = participants.reduce(
      (total, participant) => total + participant.value,
      0,
    );
    if (actualPaise !== amountPaise) {
      const difference = amountPaise - actualPaise;
      const direction = difference > 0 ? 'short' : 'over';
      throw new ApiError(
        422,
        'SPLIT_SUM_MISMATCH',
        `Split amounts add up to ${formatPaise(actualPaise)} but the expense is ${formatPaise(amountPaise)} (${formatPaise(Math.abs(difference))} ${direction}).`,
        { expectedPaise: amountPaise, actualPaise },
      );
    }
    return participants.map((participant) => ({
      user: participant.user,
      amountPaise: participant.value,
      input: participant.value,
    }));
  }

  const parts =
    splitType === 'percentage'
      ? participants.map((participant) => ({
          userId: participant.user,
          weight: participant.value,
        }))
      : participants.map((participant) => ({
          userId: participant.user,
          weight: 1,
        }));
  const shares = allocate(amountPaise, parts);

  return shares.map((share, index) => ({
    user: share.userId,
    amountPaise: share.amountPaise,
    input: splitType === 'percentage' ? participants[index].value : null,
  }));
}

async function loadExpenseForMember(expenseId, userId) {
  const expense = await Expense.findById(expenseId);
  if (!expense) {
    throw new ApiError(404, 'EXPENSE_NOT_FOUND', 'Expense not found');
  }
  const group = await Group.findOne({ _id: expense.group, members: userId });
  if (!group) {
    throw new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found');
  }
  return { expense, group };
}

export async function listExpenses(groupId, { page, limit }) {
  const filter = { group: groupId };
  const [expenses, total] = await Promise.all([
    Expense.find(filter)
      .sort({ date: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(EXPENSE_POPULATE),
    Expense.countDocuments(filter),
  ]);

  return {
    items: expenses.map(serializeExpense),
    page,
    limit,
    total,
  };
}

export async function createExpense(group, userId, body) {
  assertMembersAreInGroup(group, body.paidBy, body.participants);
  const splits = buildSplits(body);

  const expense = await Expense.create({
    group: group._id,
    description: body.description,
    amountPaise: body.amountPaise,
    paidBy: body.paidBy,
    splitType: body.splitType,
    splits,
    date: body.date ?? new Date(),
    createdBy: userId,
    updatedBy: null,
  });

  await expense.populate(EXPENSE_POPULATE);
  return serializeExpense(expense);
}

export async function getExpense(expenseId, userId) {
  const { expense } = await loadExpenseForMember(expenseId, userId);
  await expense.populate(EXPENSE_POPULATE);
  return serializeExpense(expense);
}

export async function updateExpense(expenseId, userId, body) {
  const { expense, group } = await loadExpenseForMember(expenseId, userId);
  assertMembersAreInGroup(group, body.paidBy, body.participants);
  const splits = buildSplits(body);

  expense.description = body.description;
  expense.amountPaise = body.amountPaise;
  expense.paidBy = body.paidBy;
  expense.splitType = body.splitType;
  expense.splits = splits;
  if (body.date !== undefined) {
    expense.date = body.date;
  }
  expense.updatedBy = userId;
  await expense.save();
  await expense.populate(EXPENSE_POPULATE);
  return serializeExpense(expense);
}

export async function deleteExpense(expenseId, userId) {
  const { expense } = await loadExpenseForMember(expenseId, userId);
  await expense.deleteOne();
}
