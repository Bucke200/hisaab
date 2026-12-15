import * as groupService from '../services/groupService.js';

export async function listGroups(req, res) {
  const groups = await groupService.listGroups(req.userId);
  res.status(200).json(groups);
}

export async function createGroup(req, res) {
  const group = await groupService.createGroup(req.valid.body.name, req.userId);
  res.status(201).json(group);
}

export async function getGroup(req, res) {
  const group = await groupService.getGroup(req.group);
  res.status(200).json(group);
}

export async function addMember(req, res) {
  const group = await groupService.addMember(req.group, req.valid.body.email);
  res.status(201).json(group);
}

export async function removeMember(req, res) {
  const group = await groupService.removeMember(
    req.group,
    req.valid.params.userId,
  );
  res.status(200).json(group);
}
