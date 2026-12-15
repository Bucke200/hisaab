import Group from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';

export async function loadGroupForMember(req, res, next) {
  const groupId = req.valid?.params?.groupId ?? req.params.groupId;
  const group = await Group.findOne({ _id: groupId, members: req.userId });
  if (!group) {
    return next(new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found'));
  }
  req.group = group;
  return next();
}

export default loadGroupForMember;
