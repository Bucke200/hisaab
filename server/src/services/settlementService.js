import Group from '../models/Group.js';
import Settlement from '../models/Settlement.js';
import { ApiError } from '../utils/ApiError.js';

const SETTLEMENT_POPULATE = [
  { path: 'from', select: 'name' },
  { path: 'to', select: 'name' },
  { path: 'createdBy', select: 'name' },
];

function userSummary(user) {
  return { id: String(user._id), name: user.name };
}

function serializeSettlement(settlement) {
  return {
    id: String(settlement._id),
    group: String(settlement.group),
    from: userSummary(settlement.from),
    to: userSummary(settlement.to),
    amountPaise: settlement.amountPaise,
    note: settlement.note ?? null,
    createdBy: userSummary(settlement.createdBy),
    createdAt: settlement.createdAt,
    updatedAt: settlement.updatedAt,
  };
}

function assertMembersAreInGroup(group, from, to) {
  const memberIds = new Set(group.members.map((memberId) => String(memberId)));
  if (!memberIds.has(String(from)) || !memberIds.has(String(to))) {
    throw new ApiError(
      422,
      'INVALID_PARTICIPANT',
      'Both parties must be members of the group',
    );
  }
}

export async function listSettlements(groupId, { page, limit }) {
  const filter = { group: groupId };
  const [settlements, total] = await Promise.all([
    Settlement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(SETTLEMENT_POPULATE),
    Settlement.countDocuments(filter),
  ]);

  return {
    items: settlements.map(serializeSettlement),
    page,
    limit,
    total,
  };
}

export async function createSettlement(group, userId, body) {
  assertMembersAreInGroup(group, body.from, body.to);

  const settlement = await Settlement.create({
    group: group._id,
    from: body.from,
    to: body.to,
    amountPaise: body.amountPaise,
    note: body.note ? body.note : undefined,
    createdBy: userId,
  });

  await settlement.populate(SETTLEMENT_POPULATE);
  return serializeSettlement(settlement);
}

export async function deleteSettlement(settlementId, userId) {
  const settlement = await Settlement.findById(settlementId);
  if (!settlement) {
    throw new ApiError(404, 'SETTLEMENT_NOT_FOUND', 'Settlement not found');
  }
  const group = await Group.findOne({ _id: settlement.group, members: userId });
  if (!group) {
    throw new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found');
  }
  await settlement.deleteOne();
}
