import mongoose from 'mongoose';
import { computeNet } from '../domain/balances.js';
import { simplifyDebts } from '../domain/settle.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

const mapTotals = (rows = []) =>
  rows.map((row) => ({ userId: String(row._id), amountPaise: row.total }));

export async function computeGroupNets(groupId, memberIds) {
  const groupObjectId = toObjectId(groupId);

  const [expenseAggregation, settlementAggregation] = await Promise.all([
    Expense.aggregate([
      { $match: { group: groupObjectId } },
      {
        $facet: {
          paid: [
            { $group: { _id: '$paidBy', total: { $sum: '$amountPaise' } } },
          ],
          owed: [
            { $unwind: '$splits' },
            {
              $group: {
                _id: '$splits.user',
                total: { $sum: '$splits.amountPaise' },
              },
            },
          ],
        },
      },
    ]),
    Settlement.aggregate([
      { $match: { group: groupObjectId } },
      {
        $facet: {
          sent: [{ $group: { _id: '$from', total: { $sum: '$amountPaise' } } }],
          received: [
            { $group: { _id: '$to', total: { $sum: '$amountPaise' } } },
          ],
        },
      },
    ]),
  ]);

  const { paid = [], owed = [] } = expenseAggregation[0] ?? {};
  const { sent = [], received = [] } = settlementAggregation[0] ?? {};

  return computeNet(
    memberIds,
    mapTotals(paid),
    mapTotals(owed),
    mapTotals(sent),
    mapTotals(received),
  );
}

export async function getBalances(group) {
  await group.populate('members', 'name');
  const memberIds = group.members.map((member) => String(member._id));
  const nets = await computeGroupNets(group._id, memberIds);
  const transfers = simplifyDebts(nets);
  const names = new Map(
    group.members.map((member) => [String(member._id), member.name]),
  );

  return {
    members: nets.map((entry) => ({
      user: { id: entry.userId, name: names.get(entry.userId) },
      netPaise: entry.net,
    })),
    transfers: transfers.map((transfer) => ({
      from: { id: transfer.from, name: names.get(transfer.from) },
      to: { id: transfer.to, name: names.get(transfer.to) },
      amountPaise: transfer.amountPaise,
    })),
    settled: transfers.length === 0,
  };
}

export async function getMyNetsByGroup(groupIds, userId) {
  const nets = new Map(groupIds.map((id) => [String(id), 0]));
  if (groupIds.length === 0) return nets;

  const groupObjectIds = groupIds.map(toObjectId);
  const userKey = String(userId);

  const [expenseAggregation, settlementAggregation] = await Promise.all([
    Expense.aggregate([
      { $match: { group: { $in: groupObjectIds } } },
      {
        $facet: {
          paid: [
            {
              $group: {
                _id: { group: '$group', user: '$paidBy' },
                total: { $sum: '$amountPaise' },
              },
            },
          ],
          owed: [
            { $unwind: '$splits' },
            {
              $group: {
                _id: { group: '$group', user: '$splits.user' },
                total: { $sum: '$splits.amountPaise' },
              },
            },
          ],
        },
      },
    ]),
    Settlement.aggregate([
      { $match: { group: { $in: groupObjectIds } } },
      {
        $facet: {
          sent: [
            {
              $group: {
                _id: { group: '$group', user: '$from' },
                total: { $sum: '$amountPaise' },
              },
            },
          ],
          received: [
            {
              $group: {
                _id: { group: '$group', user: '$to' },
                total: { $sum: '$amountPaise' },
              },
            },
          ],
        },
      },
    ]),
  ]);

  const apply = (rows = [], sign) => {
    for (const row of rows) {
      if (String(row._id.user) !== userKey) continue;
      const groupKey = String(row._id.group);
      nets.set(groupKey, (nets.get(groupKey) ?? 0) + sign * row.total);
    }
  };

  const { paid = [], owed = [] } = expenseAggregation[0] ?? {};
  const { sent = [], received = [] } = settlementAggregation[0] ?? {};
  apply(paid, 1);
  apply(owed, -1);
  apply(sent, 1);
  apply(received, -1);

  return nets;
}
