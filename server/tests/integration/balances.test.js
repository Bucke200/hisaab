import mongoose from 'mongoose';
import { authIpLimiter } from '../../src/middleware/rateLimits.js';
import { createAgent } from '../helpers/agent.js';
import {
  createAuthedAgent,
  createGroup,
  createUser,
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

async function setupGoaTrip() {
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
  const agent = createAuthedAgent(aarav);

  const create = async (payload) => {
    const res = await agent
      .post(`/api/groups/${group._id}/expenses`)
      .send(payload);
    if (res.status !== 201) {
      throw new Error(
        `Expense creation failed with ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
    return res.body;
  };

  const e1 = await create({
    description: 'Dinner',
    amountPaise: 120000,
    paidBy: id(aarav),
    splitType: 'equal',
    participants: [aarav, bhavya, chetan, diya].map((user) => ({
      user: id(user),
    })),
  });
  const e2 = await create({
    description: 'Cab',
    amountPaise: 90000,
    paidBy: id(bhavya),
    splitType: 'equal',
    participants: [bhavya, chetan, diya].map((user) => ({
      user: id(user),
    })),
  });
  const e3 = await create({
    description: 'Snacks',
    amountPaise: 40000,
    paidBy: id(chetan),
    splitType: 'exact',
    participants: [
      { user: id(aarav), value: 10000 },
      { user: id(diya), value: 30000 },
    ],
  });

  return { aarav, bhavya, chetan, diya, group, agent, expenses: [e1, e2, e3] };
}

describe('GET /api/groups/:groupId/balances', () => {
  it('returns the exact Goa trip balances and transfers JSON (A4/A5)', async () => {
    const { aarav, bhavya, chetan, diya, group } = await setupGoaTrip();

    const res = await createAuthedAgent(diya).get(
      `/api/groups/${group._id}/balances`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      members: [
        { user: { id: id(aarav), name: 'Aarav' }, netPaise: 80000 },
        { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 30000 },
        { user: { id: id(chetan), name: 'Chetan' }, netPaise: -20000 },
        { user: { id: id(diya), name: 'Diya' }, netPaise: -90000 },
      ],
      transfers: [
        {
          from: { id: id(diya), name: 'Diya' },
          to: { id: id(aarav), name: 'Aarav' },
          amountPaise: 80000,
        },
        {
          from: { id: id(chetan), name: 'Chetan' },
          to: { id: id(bhavya), name: 'Bhavya' },
          amountPaise: 20000,
        },
        {
          from: { id: id(diya), name: 'Diya' },
          to: { id: id(bhavya), name: 'Bhavya' },
          amountPaise: 10000,
        },
      ],
      settled: false,
    });
    expect(
      res.body.members.reduce((sum, member) => sum + member.netPaise, 0),
    ).toBe(0);
  });

  it('updates balances after deleting E3', async () => {
    const { aarav, bhavya, chetan, diya, group, agent, expenses } =
      await setupGoaTrip();

    const deleted = await agent.delete(`/api/expenses/${expenses[2].id}`);
    expect(deleted.status).toBe(204);

    const res = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(res.status).toBe(200);
    expect(res.body.members).toEqual([
      { user: { id: id(aarav), name: 'Aarav' }, netPaise: 90000 },
      { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 30000 },
      { user: { id: id(chetan), name: 'Chetan' }, netPaise: -60000 },
      { user: { id: id(diya), name: 'Diya' }, netPaise: -60000 },
    ]);
    expect(res.body.transfers).toHaveLength(3);
    expect(res.body.settled).toBe(false);

    const remaining = new Map(
      res.body.members.map((member) => [member.user.id, member.netPaise]),
    );
    for (const transfer of res.body.transfers) {
      remaining.set(
        transfer.from.id,
        remaining.get(transfer.from.id) + transfer.amountPaise,
      );
      remaining.set(
        transfer.to.id,
        remaining.get(transfer.to.id) - transfer.amountPaise,
      );
    }
    expect([...remaining.values()].every((value) => value === 0)).toBe(true);
  });

  it('regression: aggregate $match uses ObjectId so single-expense balances are non-zero', async () => {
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
    const agent = createAuthedAgent(aarav);
    const expense = await agent.post(`/api/groups/${group._id}/expenses`).send({
      description: 'Groceries',
      amountPaise: 10000,
      paidBy: id(aarav),
      splitType: 'equal',
      participants: [{ user: id(aarav) }, { user: id(bhavya) }],
    });
    expect(expense.status).toBe(201);

    const res = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      members: [
        { user: { id: id(aarav), name: 'Aarav' }, netPaise: 5000 },
        { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: -5000 },
      ],
      transfers: [
        {
          from: { id: id(bhavya), name: 'Bhavya' },
          to: { id: id(aarav), name: 'Aarav' },
          amountPaise: 5000,
        },
      ],
      settled: false,
    });
  });

  it('returns zero balances and settled true for a group with no activity', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const group = await createGroup({
      name: 'Quiet group',
      creator: aarav,
      members: [bhavya],
    });

    const res = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      members: [
        { user: { id: id(aarav), name: 'Aarav' }, netPaise: 0 },
        { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 0 },
      ],
      transfers: [],
      settled: true,
    });
  });

  it('returns 404 GROUP_NOT_FOUND to non-members and validates the group id', async () => {
    const { aarav, group } = await setupGoaTrip();
    const { user: outsider } = await createUser();

    const nonMember = await createAuthedAgent(outsider).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknown = await createAuthedAgent(aarav).get(
      `/api/groups/${new mongoose.Types.ObjectId()}/balances`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('GROUP_NOT_FOUND');

    const invalid = await createAuthedAgent(aarav).get(
      '/api/groups/not-an-id/balances',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const unauthenticated = await createAgent().get(
      `/api/groups/${group._id}/balances`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});
