import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import Settlement from '../models/Settlement.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { computeGroupNets, getMyNetsByGroup } from './balanceService.js';

const MAX_MEMBERS = 50;

const GROUP_POPULATE = [
  { path: 'members', select: 'name email' },
  { path: 'createdBy', select: 'name' },
];

function serializeGroup(group) {
  return {
    id: String(group._id),
    name: group.name,
    members: group.members.map((member) => ({
      id: String(member._id),
      name: member.name,
      email: member.email,
    })),
    createdBy: {
      id: String(group.createdBy._id),
      name: group.createdBy.name,
    },
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
}

export async function listGroups(userId) {
  const groups = await Group.find({ members: userId }).sort({
    createdAt: -1,
    _id: -1,
  });
  const nets = await getMyNetsByGroup(
    groups.map((group) => group._id),
    userId,
  );
  return groups.map((group) => ({
    id: String(group._id),
    name: group.name,
    memberCount: group.members.length,
    myNetPaise: nets.get(String(group._id)) ?? 0,
    updatedAt: group.updatedAt,
  }));
}

export async function createGroup(name, userId) {
  const group = await Group.create({
    name,
    members: [userId],
    createdBy: userId,
  });
  await group.populate(GROUP_POPULATE);
  return serializeGroup(group);
}

export async function getGroup(group) {
  await group.populate(GROUP_POPULATE);
  return serializeGroup(group);
}

function findGroupWithAddedMember(groupId, userId) {
  return Group.findOneAndUpdate(
    {
      _id: groupId,
      members: mongoose.trusted({ $ne: userId }),
      [`members.${MAX_MEMBERS - 1}`]: mongoose.trusted({ $exists: false }),
    },
    { $push: { members: userId } },
    { returnDocument: 'after', runValidators: true },
  ).populate(GROUP_POPULATE);
}

async function throwAddMemberConflict(groupId, userId) {
  const fresh = await Group.findById(groupId);
  if (!fresh) {
    throw new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found');
  }
  const isMember = fresh.members.some(
    (memberId) => String(memberId) === String(userId),
  );
  if (isMember) {
    throw new ApiError(
      409,
      'ALREADY_MEMBER',
      'User is already a member of this group',
    );
  }
  if (fresh.members.length >= MAX_MEMBERS) {
    throw new ApiError(
      422,
      'GROUP_FULL',
      'Group cannot have more than 50 members',
    );
  }
}

export async function addMember(group, email) {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(
      404,
      'USER_NOT_FOUND',
      'No account found with that email',
    );
  }

  let updated = await findGroupWithAddedMember(group._id, user._id);
  if (!updated) {
    await throwAddMemberConflict(group._id, user._id);
    updated = await findGroupWithAddedMember(group._id, user._id);
    if (!updated) {
      await throwAddMemberConflict(group._id, user._id);
      throw new Error('Could not add member after concurrent group updates');
    }
  }
  return serializeGroup(updated);
}

export async function removeMember(group, userId) {
  const targetId = String(userId);
  const isMember = group.members.some(
    (memberId) => String(memberId) === targetId,
  );
  if (!isMember) {
    throw new ApiError(
      404,
      'MEMBER_NOT_FOUND',
      'Member not found in this group',
    );
  }
  if (String(group.createdBy) === targetId) {
    throw new ApiError(
      422,
      'CANNOT_REMOVE_CREATOR',
      'The group creator cannot be removed',
    );
  }
  const memberIds = group.members.map((memberId) => String(memberId));
  const nets = await computeGroupNets(group._id, memberIds);
  const netPaise = nets.find((entry) => entry.userId === targetId)?.net ?? 0;
  if (netPaise !== 0) {
    throw new ApiError(
      422,
      'MEMBER_HAS_BALANCE',
      'Member must have a zero net balance before removal',
      { netPaise },
    );
  }
  const [expenseCount, settlementCount] = await Promise.all([
    Expense.countDocuments({
      group: group._id,
      $or: [{ paidBy: userId }, { 'splits.user': userId }],
    }),
    Settlement.countDocuments({
      group: group._id,
      $or: [{ from: userId }, { to: userId }],
    }),
  ]);
  if (expenseCount > 0 || settlementCount > 0) {
    throw new ApiError(
      422,
      'MEMBER_HAS_HISTORY',
      'Member has expense or settlement history and cannot be removed',
      { expenseCount, settlementCount },
    );
  }
  group.members.pull(userId);
  await group.save();
  await group.populate(GROUP_POPULATE);
  return serializeGroup(group);
}
