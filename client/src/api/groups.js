import api from './client.js';

export async function listGroups() {
  const { data } = await api.get('/groups');
  return data;
}

export async function createGroup({ name }) {
  const { data } = await api.post('/groups', { name });
  return data;
}

export async function getGroup(groupId) {
  const { data } = await api.get(`/groups/${groupId}`);
  return data;
}

export async function addMember(groupId, { email }) {
  const { data } = await api.post(`/groups/${groupId}/members`, { email });
  return data;
}

export async function removeMember(groupId, userId) {
  const { data } = await api.delete(`/groups/${groupId}/members/${userId}`);
  return data;
}
