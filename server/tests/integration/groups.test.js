import mongoose from 'mongoose';
import { authIpLimiter } from '../../src/middleware/rateLimits.js';
import { createAgent } from '../helpers/agent.js';
import {
  createAuthedAgent,
  createGroup,
  createUser,
  createUsers,
} from '../helpers/factories.js';
import { clearTestDb, startTestDb, stopTestDb } from '../helpers/db.js';

const id = (user) => String(user._id);

beforeAll(async () => {
  await startTestDb();
}, 300000);

beforeEach(async () => {
  await authIpLimiter.resetKey('ip:127.0.0.1');
  await authIpLimiter.resetKey('ip:::ffff:127.0.0.1');
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

describe('POST /api/groups', () => {
  it('creates a group with the creator as its only member', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const agent = createAuthedAgent(aarav);

    const res = await agent.post('/api/groups').send({ name: '  Goa trip  ' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Goa trip',
      members: [{ id: id(aarav), name: 'Aarav', email: 'aarav@example.com' }],
      createdBy: { id: id(aarav), name: 'Aarav' },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(res.body._id).toBeUndefined();
    expect(res.body.__v).toBeUndefined();
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
  });

  it('validates the group name', async () => {
    const { user } = await createUser();
    const agent = createAuthedAgent(user);

    const missing = await agent.post('/api/groups').send({});
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('VALIDATION_ERROR');
    expect(missing.body.error.message).toBe('Some fields are invalid');
    expect(missing.body.error.details).toEqual([
      { path: 'body.name', message: expect.any(String) },
    ]);

    const tooLong = await agent
      .post('/api/groups')
      .send({ name: 'a'.repeat(61) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('VALIDATION_ERROR');
    expect(tooLong.body.error.details).toEqual([
      { path: 'body.name', message: expect.any(String) },
    ]);
  });

  it('requires authentication', async () => {
    const res = await createAgent().post('/api/groups').send({ name: 'Trip' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('GET /api/groups', () => {
  it('returns a plain array of only my groups with myNetPaise', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const { user: chetan } = await createUser({
      name: 'Chetan',
      email: 'chetan@example.com',
    });
    const aaravAgent = createAuthedAgent(aarav);
    const bhavyaAgent = createAuthedAgent(bhavya);

    const flat = await createGroup({
      name: 'Flat',
      creator: aarav,
      members: [bhavya],
    });
    const trip = await createGroup({
      name: 'Trip',
      creator: aarav,
      members: [bhavya, chetan],
    });
    await createGroup({ name: 'Office', creator: bhavya });

    const expenseRes = await aaravAgent
      .post(`/api/groups/${trip._id}/expenses`)
      .send({
        description: 'Lunch',
        amountPaise: 10000,
        paidBy: id(aarav),
        splitType: 'equal',
        participants: [{ user: id(aarav) }, { user: id(bhavya) }],
      });
    expect(expenseRes.status).toBe(201);

    const settlementRes = await bhavyaAgent
      .post(`/api/groups/${trip._id}/settlements`)
      .send({
        from: id(bhavya),
        to: id(aarav),
        amountPaise: 2000,
      });
    expect(settlementRes.status).toBe(201);

    const res = await aaravAgent.get('/api/groups');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(2);

    const byName = Object.fromEntries(
      res.body.map((group) => [group.name, group]),
    );
    expect(byName.Office).toBeUndefined();
    expect(Object.keys(byName.Flat).sort()).toEqual([
      'id',
      'memberCount',
      'myNetPaise',
      'name',
      'updatedAt',
    ]);
    expect(byName.Flat).toEqual(
      expect.objectContaining({
        id: String(flat._id),
        name: 'Flat',
        memberCount: 2,
        myNetPaise: 0,
        updatedAt: expect.any(String),
      }),
    );
    expect(byName.Trip).toEqual(
      expect.objectContaining({
        id: String(trip._id),
        name: 'Trip',
        memberCount: 3,
        myNetPaise: 3000,
        updatedAt: expect.any(String),
      }),
    );

    const bhavyaRes = await bhavyaAgent.get('/api/groups');
    expect(bhavyaRes.status).toBe(200);
    const byNameForBhavya = Object.fromEntries(
      bhavyaRes.body.map((group) => [group.name, group]),
    );
    expect(Object.keys(byNameForBhavya).sort()).toEqual([
      'Flat',
      'Office',
      'Trip',
    ]);
    expect(byNameForBhavya.Flat.myNetPaise).toBe(0);
    expect(byNameForBhavya.Trip.myNetPaise).toBe(-3000);
    expect(byNameForBhavya.Office.myNetPaise).toBe(0);
  });

  it('requires authentication', async () => {
    const res = await createAgent().get('/api/groups');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('GET /api/groups/:groupId', () => {
  it('returns the group with populated members to any member', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const group = await createGroup({
      name: 'Goa trip',
      creator: aarav,
      members: [bhavya],
    });

    const res = await createAuthedAgent(bhavya).get(`/api/groups/${group._id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: String(group._id),
      name: 'Goa trip',
      members: [
        { id: id(aarav), name: 'Aarav', email: 'aarav@example.com' },
        { id: id(bhavya), name: 'Bhavya', email: 'bhavya@example.com' },
      ],
      createdBy: { id: id(aarav), name: 'Aarav' },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('returns 404 GROUP_NOT_FOUND to non-members and unknown groups', async () => {
    const { user: aarav } = await createUser();
    const { user: outsider } = await createUser();
    const group = await createGroup({ creator: aarav });

    const nonMember = await createAuthedAgent(outsider).get(
      `/api/groups/${group._id}`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknownId = new mongoose.Types.ObjectId().toString();
    const unknown = await createAuthedAgent(aarav).get(
      `/api/groups/${unknownId}`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('GROUP_NOT_FOUND');
  });

  it('returns 400 VALIDATION_ERROR for an invalid group id and 401 without auth', async () => {
    const { user } = await createUser();
    const invalid = await createAuthedAgent(user).get('/api/groups/not-an-id');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details).toEqual([
      expect.objectContaining({ path: 'params.groupId' }),
    ]);

    const unauthenticated = await createAgent().get(
      `/api/groups/${new mongoose.Types.ObjectId()}`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('POST /api/groups/:groupId/members', () => {
  it('adds a registered user by email and returns the populated group', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const group = await createGroup({ creator: aarav });

    const res = await createAuthedAgent(aarav)
      .post(`/api/groups/${group._id}/members`)
      .send({ email: '  BHAVYA@EXAMPLE.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.members).toEqual([
      { id: id(aarav), name: 'Aarav', email: 'aarav@example.com' },
      { id: id(bhavya), name: 'Bhavya', email: 'bhavya@example.com' },
    ]);

    const fetched = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}`,
    );
    expect(fetched.status).toBe(200);
  });

  it('returns 404 USER_NOT_FOUND, 409 ALREADY_MEMBER and 400 for invalid email', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const group = await createGroup({ creator: aarav });
    const agent = createAuthedAgent(aarav);

    const unknown = await agent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: 'nobody@example.com' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('USER_NOT_FOUND');

    const existing = await agent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: aarav.email });
    expect(existing.status).toBe(409);
    expect(existing.body.error.code).toBe('ALREADY_MEMBER');

    const invalid = await agent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: 'not-an-email' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details).toEqual([
      expect.objectContaining({ path: 'body.email' }),
    ]);

    const tooLong = await agent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: `${'a'.repeat(255)}@example.com` });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('VALIDATION_ERROR');
    expect(tooLong.body.error.details).toEqual([
      expect.objectContaining({ path: 'body.email' }),
    ]);
  });

  it('returns 404 GROUP_NOT_FOUND when a non-member tries to add someone', async () => {
    const { user: aarav } = await createUser();
    const { user: outsider } = await createUser();
    const { user: target } = await createUser();
    const group = await createGroup({ creator: aarav });

    const res = await createAuthedAgent(outsider)
      .post(`/api/groups/${group._id}/members`)
      .send({ email: target.email });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('GROUP_NOT_FOUND');
  });

  it('returns 422 GROUP_FULL when adding a 51st member', async () => {
    const { user: creator } = await createUser({
      name: 'Creator',
      email: 'creator@example.com',
    });
    const others = await createUsers(50);
    const group = await createGroup({
      name: 'Big group',
      creator,
      members: others.slice(0, 49),
    });
    const agent = createAuthedAgent(creator);

    const res = await agent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: others[49].email });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('GROUP_FULL');

    const fetched = await agent.get(`/api/groups/${group._id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.members).toHaveLength(50);
  }, 30000);

  it('serialises concurrent adds at the 50-member limit', async () => {
    const { user: creator } = await createUser({
      name: 'Creator',
      email: 'creator@example.com',
    });
    const others = await createUsers(50);
    const group = await createGroup({
      name: 'Big group',
      creator,
      members: others.slice(0, 48),
    });
    const agent = createAuthedAgent(creator);

    const responses = await Promise.all([
      agent
        .post(`/api/groups/${group._id}/members`)
        .send({ email: others[48].email }),
      agent
        .post(`/api/groups/${group._id}/members`)
        .send({ email: others[49].email }),
    ]);
    expect(responses.map((res) => res.status).sort((a, b) => a - b)).toEqual([
      201, 422,
    ]);

    const fetched = await agent.get(`/api/groups/${group._id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.members).toHaveLength(50);
    expect(new Set(fetched.body.members.map((member) => member.id)).size).toBe(
      50,
    );
  }, 30000);
});

async function setupRemovalGroup() {
  const { user: aarav } = await createUser({
    name: 'Aarav',
    email: 'aarav@example.com',
  });
  const { user: bhavya } = await createUser({
    name: 'Bhavya',
    email: 'bhavya@example.com',
  });
  const { user: chetan } = await createUser({
    name: 'Chetan',
    email: 'chetan@example.com',
  });
  const { user: diya } = await createUser({
    name: 'Diya',
    email: 'diya@example.com',
  });
  const group = await createGroup({
    name: 'Goa trip',
    creator: aarav,
    members: [bhavya, chetan, diya],
  });
  return { aarav, bhavya, chetan, diya, group };
}

describe('DELETE /api/groups/:groupId/members/:userId', () => {
  it('returns 422 MEMBER_HAS_HISTORY when a settled-up member appears in an expense and its settlements (repro)', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const { user: chetan } = await createUser({
      name: 'Chetan',
      email: 'chetan@example.com',
    });
    const group = await createGroup({
      name: 'Goa trip',
      creator: aarav,
      members: [bhavya, chetan],
    });
    const aaravAgent = createAuthedAgent(aarav);
    const bhavyaAgent = createAuthedAgent(bhavya);

    const dinner = await createAuthedAgent(chetan)
      .post(`/api/groups/${group._id}/expenses`)
      .send({
        description: 'Dinner',
        amountPaise: 30000,
        paidBy: id(chetan),
        splitType: 'equal',
        participants: [
          { user: id(aarav) },
          { user: id(bhavya) },
          { user: id(chetan) },
        ],
      });
    expect(dinner.status).toBe(201);

    const settleA = await aaravAgent
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(aarav), to: id(chetan), amountPaise: 10000 });
    expect(settleA.status).toBe(201);

    const settleB = await bhavyaAgent
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(bhavya), to: id(chetan), amountPaise: 10000 });
    expect(settleB.status).toBe(201);

    const before = await aaravAgent.get(`/api/groups/${group._id}/balances`);
    expect(before.status).toBe(200);
    expect(
      before.body.members.find((member) => member.user.id === id(chetan))
        .netPaise,
    ).toBe(0);
    expect(
      before.body.members.reduce((sum, member) => sum + member.netPaise, 0),
    ).toBe(0);

    const removed = await aaravAgent.delete(
      `/api/groups/${group._id}/members/${chetan._id}`,
    );
    expect(removed.status).toBe(422);
    expect(removed.body.error.code).toBe('MEMBER_HAS_HISTORY');
    expect(removed.body.error.message).toBe(
      'Member has expense or settlement history and cannot be removed',
    );
    expect(removed.body.error.details).toEqual({
      expenseCount: 1,
      settlementCount: 2,
    });

    const deletedExpense = await aaravAgent.delete(
      `/api/expenses/${dinner.body.id}`,
    );
    expect(deletedExpense.status).toBe(204);

    const after = await aaravAgent.get(`/api/groups/${group._id}/balances`);
    expect(after.status).toBe(200);
    expect(after.body.members).toEqual([
      { user: { id: id(aarav), name: 'Aarav' }, netPaise: 10000 },
      { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 10000 },
      { user: { id: id(chetan), name: 'Chetan' }, netPaise: -20000 },
    ]);
    expect(
      after.body.members.reduce((sum, member) => sum + member.netPaise, 0),
    ).toBe(0);
    expect(after.body.transfers).toHaveLength(2);
    expect(
      after.body.transfers.every((transfer) => transfer.from.id === id(chetan)),
    ).toBe(true);
    expect(
      after.body.transfers.reduce(
        (sum, transfer) => sum + transfer.amountPaise,
        0,
      ),
    ).toBe(20000);
    expect(after.body.settled).toBe(false);

    const fetched = await aaravAgent.get(`/api/groups/${group._id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.members.map((member) => member.id)).toEqual([
      id(aarav),
      id(bhavya),
      id(chetan),
    ]);
  });

  it('returns 422 MEMBER_HAS_HISTORY for a zero-net member with settlement-only history', async () => {
    const { aarav, bhavya, chetan, group } = await setupRemovalGroup();
    const aaravAgent = createAuthedAgent(aarav);
    const bhavyaAgent = createAuthedAgent(bhavya);
    const chetanAgent = createAuthedAgent(chetan);

    const first = await bhavyaAgent
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(bhavya), to: id(aarav), amountPaise: 5000 });
    expect(first.status).toBe(201);

    const second = await chetanAgent
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(chetan), to: id(bhavya), amountPaise: 5000 });
    expect(second.status).toBe(201);

    const balances = await aaravAgent.get(`/api/groups/${group._id}/balances`);
    expect(balances.status).toBe(200);
    expect(
      balances.body.members.find((member) => member.user.id === id(bhavya))
        .netPaise,
    ).toBe(0);

    const res = await aaravAgent.delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('MEMBER_HAS_HISTORY');
    expect(res.body.error.details).toEqual({
      expenseCount: 0,
      settlementCount: 2,
    });

    const fetched = await aaravAgent.get(`/api/groups/${group._id}`);
    expect(fetched.body.members.map((member) => member.id)).toContain(
      id(bhavya),
    );
  });

  it('removes a pristine member with no history, denies access, keeps nets summing to 0 and allows re-adding by email', async () => {
    const { aarav, group } = await setupRemovalGroup();
    const { user: esha } = await createUser({
      name: 'Esha',
      email: 'esha@example.com',
    });
    const aaravAgent = createAuthedAgent(aarav);
    const eshaAgent = createAuthedAgent(esha);

    const added = await aaravAgent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: esha.email });
    expect(added.status).toBe(201);
    expect(added.body.members).toHaveLength(5);

    const removed = await aaravAgent.delete(
      `/api/groups/${group._id}/members/${esha._id}`,
    );
    expect(removed.status).toBe(200);
    expect(removed.body.members).toHaveLength(4);
    expect(removed.body.members.some((member) => member.id === id(esha))).toBe(
      false,
    );

    const removedAccess = await eshaAgent.get(`/api/groups/${group._id}`);
    expect(removedAccess.status).toBe(404);
    expect(removedAccess.body.error.code).toBe('GROUP_NOT_FOUND');

    const balances = await aaravAgent.get(`/api/groups/${group._id}/balances`);
    expect(balances.status).toBe(200);
    expect(
      balances.body.members.reduce((sum, member) => sum + member.netPaise, 0),
    ).toBe(0);
    expect(balances.body.members.every((member) => member.netPaise === 0)).toBe(
      true,
    );

    const readded = await aaravAgent
      .post(`/api/groups/${group._id}/members`)
      .send({ email: esha.email });
    expect(readded.status).toBe(201);
    expect(readded.body.members).toHaveLength(5);

    const accessRestored = await eshaAgent.get(`/api/groups/${group._id}`);
    expect(accessRestored.status).toBe(200);
  });

  it('allows a non-creator to remove themselves when settled up, even as the last non-creator', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const group = await createGroup({
      name: 'Flat',
      creator: aarav,
      members: [bhavya],
    });
    const bhavyaAgent = createAuthedAgent(bhavya);

    const res = await bhavyaAgent.delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.members).toEqual([
      { id: id(aarav), name: 'Aarav', email: 'aarav@example.com' },
    ]);
    expect(res.body.createdBy).toEqual({ id: id(aarav), name: 'Aarav' });

    const denied = await bhavyaAgent.get(`/api/groups/${group._id}`);
    expect(denied.status).toBe(404);
    expect(denied.body.error.code).toBe('GROUP_NOT_FOUND');
  });

  it('returns 404 MEMBER_NOT_FOUND when the target is not a member', async () => {
    const { aarav, group } = await setupRemovalGroup();
    const { user: outsider } = await createUser();
    const agent = createAuthedAgent(aarav);

    const notMember = await agent.delete(
      `/api/groups/${group._id}/members/${outsider._id}`,
    );
    expect(notMember.status).toBe(404);
    expect(notMember.body.error.code).toBe('MEMBER_NOT_FOUND');

    const unknownUser = await agent.delete(
      `/api/groups/${group._id}/members/${new mongoose.Types.ObjectId()}`,
    );
    expect(unknownUser.status).toBe(404);
    expect(unknownUser.body.error.code).toBe('MEMBER_NOT_FOUND');

    const fetched = await agent.get(`/api/groups/${group._id}`);
    expect(fetched.body.members).toHaveLength(4);
  });

  it('returns 422 CANNOT_REMOVE_CREATOR before the balance check', async () => {
    const { aarav, bhavya, group } = await setupRemovalGroup();
    const aaravAgent = createAuthedAgent(aarav);
    const bhavyaAgent = createAuthedAgent(bhavya);

    const expense = await aaravAgent
      .post(`/api/groups/${group._id}/expenses`)
      .send({
        description: 'Dinner',
        amountPaise: 10000,
        paidBy: id(aarav),
        splitType: 'equal',
        participants: [{ user: id(aarav) }, { user: id(bhavya) }],
      });
    expect(expense.status).toBe(201);

    const byOther = await bhavyaAgent.delete(
      `/api/groups/${group._id}/members/${aarav._id}`,
    );
    expect(byOther.status).toBe(422);
    expect(byOther.body.error.code).toBe('CANNOT_REMOVE_CREATOR');

    const bySelf = await aaravAgent.delete(
      `/api/groups/${group._id}/members/${aarav._id}`,
    );
    expect(bySelf.status).toBe(422);
    expect(bySelf.body.error.code).toBe('CANNOT_REMOVE_CREATOR');

    const fetched = await aaravAgent.get(`/api/groups/${group._id}`);
    expect(fetched.body.members).toHaveLength(4);
  });

  it('returns 422 MEMBER_HAS_BALANCE with details.netPaise when the member owes money', async () => {
    const { aarav, bhavya, group } = await setupRemovalGroup();
    const agent = createAuthedAgent(aarav);

    const expense = await agent.post(`/api/groups/${group._id}/expenses`).send({
      description: 'Dinner',
      amountPaise: 10000,
      paidBy: id(aarav),
      splitType: 'equal',
      participants: [{ user: id(aarav) }, { user: id(bhavya) }],
    });
    expect(expense.status).toBe(201);

    const res = await agent.delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('MEMBER_HAS_BALANCE');
    expect(res.body.error.details).toEqual({ netPaise: -5000 });

    const fetched = await agent.get(`/api/groups/${group._id}`);
    expect(fetched.body.members).toHaveLength(4);
  });

  it('returns 422 MEMBER_HAS_BALANCE with a positive netPaise when the member is owed money', async () => {
    const { aarav, bhavya, group } = await setupRemovalGroup();
    const agent = createAuthedAgent(aarav);

    const expense = await agent.post(`/api/groups/${group._id}/expenses`).send({
      description: 'Dinner',
      amountPaise: 10000,
      paidBy: id(bhavya),
      splitType: 'equal',
      participants: [{ user: id(aarav) }, { user: id(bhavya) }],
    });
    expect(expense.status).toBe(201);

    const res = await createAuthedAgent(bhavya).delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('MEMBER_HAS_BALANCE');
    expect(res.body.error.details).toEqual({ netPaise: 5000 });
  });

  it('returns 403 CSRF_HEADER_MISSING for DELETE without the CSRF header', async () => {
    const { bhavya, group } = await setupRemovalGroup();
    const res = await createAgent().raw.delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });

  it('validates both ids and returns 404/401 for non-members, unknown groups and unauthenticated calls', async () => {
    const { aarav, bhavya, group } = await setupRemovalGroup();
    const agent = createAuthedAgent(aarav);
    const { user: outsider } = await createUser();
    const outsiderAgent = createAuthedAgent(outsider);

    const badGroup = await agent.delete(
      `/api/groups/not-an-id/members/${bhavya._id}`,
    );
    expect(badGroup.status).toBe(400);
    expect(badGroup.body.error.code).toBe('VALIDATION_ERROR');
    expect(badGroup.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'params.groupId' }),
      ]),
    );

    const badUser = await agent.delete(
      `/api/groups/${group._id}/members/not-an-id`,
    );
    expect(badUser.status).toBe(400);
    expect(badUser.body.error.code).toBe('VALIDATION_ERROR');
    expect(badUser.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'params.userId' }),
      ]),
    );

    const nonMember = await outsiderAgent.delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknownGroup = await agent.delete(
      `/api/groups/${new mongoose.Types.ObjectId()}/members/${bhavya._id}`,
    );
    expect(unknownGroup.status).toBe(404);
    expect(unknownGroup.body.error.code).toBe('GROUP_NOT_FOUND');

    const unauthenticated = await createAgent().delete(
      `/api/groups/${group._id}/members/${bhavya._id}`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});
