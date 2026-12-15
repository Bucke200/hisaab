import Group from '../models/Group.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { getMyNetsByGroup } from './balanceService.js';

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

export async function addMember(group, email) {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(
      404,
      'USER_NOT_FOUND',
      'No account found with that email',
    );
  }
  const isMember = group.members.some(
    (memberId) => String(memberId) === String(user._id),
  );
  if (isMember) {
    throw new ApiError(
      409,
      'ALREADY_MEMBER',
      'User is already a member of this group',
    );
  }
  if (group.members.length >= MAX_MEMBERS) {
    throw new ApiError(
      422,
      'GROUP_FULL',
      'Group cannot have more than 50 members',
    );
  }
  group.members.push(user._id);
  await group.save();
  await group.populate(GROUP_POPULATE);
  return serializeGroup(group);
}
