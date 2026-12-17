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

  await create({
    description: 'Dinner',
    amountPaise: 120000,
    paidBy: id(aarav),
    splitType: 'equal',
    participants: [aarav, bhavya, chetan, diya].map((user) => ({
      user: id(user),
    })),
  });
  await create({
    description: 'Cab',
    amountPaise: 90000,
    paidBy: id(bhavya),
    splitType: 'equal',
    participants: [bhavya, chetan, diya].map((user) => ({
      user: id(user),
    })),
  });
  await create({
    description: 'Snacks',
    amountPaise: 40000,
    paidBy: id(chetan),
    splitType: 'exact',
    participants: [
      { user: id(aarav), value: 10000 },
      { user: id(diya), value: 30000 },
    ],
  });

  return { aarav, bhavya, chetan, diya, group, agent };
}

function goaBalances(aarav, bhavya, chetan, diya) {
  return {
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
  };
}

describe('POST /api/groups/:groupId/settlements', () => {
  it('records D -> A 80,000 and balances show 2 remaining transfers', async () => {
    const { aarav, bhavya, chetan, diya, group } = await setupGoaTrip();

    const res = await createAuthedAgent(diya)
      .post(`/api/groups/${group._id}/settlements`)
      .send({
        from: id(diya),
        to: id(aarav),
        amountPaise: 80000,
        note: '  UPI  ',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      group: String(group._id),
      from: { id: id(diya), name: 'Diya' },
      to: { id: id(aarav), name: 'Aarav' },
      amountPaise: 80000,
      note: 'UPI',
      createdBy: { id: id(diya), name: 'Diya' },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(res.body._id).toBeUndefined();

    const balances = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(balances.status).toBe(200);
    expect(balances.body).toEqual({
      members: [
        { user: { id: id(aarav), name: 'Aarav' }, netPaise: 0 },
        { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 30000 },
        { user: { id: id(chetan), name: 'Chetan' }, netPaise: -20000 },
        { user: { id: id(diya), name: 'Diya' }, netPaise: -10000 },
      ],
      transfers: [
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

    const list = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/settlements`,
    );
    expect(list.status).toBe(200);
    expect(list.body).toEqual({
      items: [res.body],
      page: 1,
      limit: 20,
      total: 1,
    });
  });

  it('rejects from = to with 400 VALIDATION_ERROR', async () => {
    const { aarav, group, agent } = await setupGoaTrip();

    const res = await agent.post(`/api/groups/${group._id}/settlements`).send({
      from: id(aarav),
      to: id(aarav),
      amountPaise: 1000,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'body.to',
          message: 'From and to must be different users',
        }),
      ]),
    );

    const list = await agent.get(`/api/groups/${group._id}/settlements`);
    expect(list.body.total).toBe(0);
  });

  it('returns 422 INVALID_PARTICIPANT for a non-member party', async () => {
    const { aarav, group, agent } = await setupGoaTrip();
    const { user: outsider } = await createUser({
      name: 'Outsider',
      email: 'outsider@example.com',
    });

    const asFrom = await agent
      .post(`/api/groups/${group._id}/settlements`)
      .send({
        from: id(outsider),
        to: id(aarav),
        amountPaise: 1000,
      });
    expect(asFrom.status).toBe(422);
    expect(asFrom.body.error.code).toBe('INVALID_PARTICIPANT');

    const asTo = await agent.post(`/api/groups/${group._id}/settlements`).send({
      from: id(aarav),
      to: id(outsider),
      amountPaise: 1000,
    });
    expect(asTo.status).toBe(422);
    expect(asTo.body.error.code).toBe('INVALID_PARTICIPANT');

    const list = await agent.get(`/api/groups/${group._id}/settlements`);
    expect(list.body.total).toBe(0);
  });

  it('validates amounts, notes, ids and group membership', async () => {
    const { aarav, bhavya, group, agent } = await setupGoaTrip();
    const { user: outsider } = await createUser();
    const cases = [
      {
        body: { from: id(bhavya), to: id(aarav), amountPaise: 0 },
        path: 'body.amountPaise',
      },
      {
        body: { from: id(bhavya), to: id(aarav), amountPaise: 10.5 },
        path: 'body.amountPaise',
      },
      {
        body: {
          from: id(bhavya),
          to: id(aarav),
          amountPaise: 1000000001,
        },
        path: 'body.amountPaise',
      },
      {
        body: {
          from: id(bhavya),
          to: id(aarav),
          amountPaise: 100,
          note: 'a'.repeat(121),
        },
        path: 'body.note',
      },
      {
        body: { from: 'not-an-id', to: id(aarav), amountPaise: 100 },
        path: 'body.from',
      },
    ];

    for (const { body, path } of cases) {
      const res = await agent
        .post(`/api/groups/${group._id}/settlements`)
        .send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path })]),
      );
    }

    const outsiderList = await createAuthedAgent(outsider).get(
      `/api/groups/${group._id}/settlements`,
    );
    expect(outsiderList.status).toBe(404);
    expect(outsiderList.body.error.code).toBe('GROUP_NOT_FOUND');

    const outsiderPost = await createAuthedAgent(outsider)
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(aarav), to: id(bhavya), amountPaise: 100 });
    expect(outsiderPost.status).toBe(404);
    expect(outsiderPost.body.error.code).toBe('GROUP_NOT_FOUND');

    const invalidGroup = await agent.get('/api/groups/not-an-id/settlements');
    expect(invalidGroup.status).toBe(400);
    expect(invalidGroup.body.error.code).toBe('VALIDATION_ERROR');

    const unauthenticated = await createAgent().get(
      `/api/groups/${group._id}/settlements`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('accepts an overpayment and flips the balance sign', async () => {
    const { aarav, bhavya, chetan, diya, group } = await setupGoaTrip();

    const created = await createAuthedAgent(aarav)
      .post(`/api/groups/${group._id}/settlements`)
      .send({
        from: id(diya),
        to: id(aarav),
        amountPaise: 100000,
      });
    expect(created.status).toBe(201);

    const res = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(res.status).toBe(200);
    expect(res.body.members).toEqual([
      { user: { id: id(aarav), name: 'Aarav' }, netPaise: -20000 },
      { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 30000 },
      { user: { id: id(chetan), name: 'Chetan' }, netPaise: -20000 },
      { user: { id: id(diya), name: 'Diya' }, netPaise: 10000 },
    ]);
    const aaravBalance = res.body.members[0];
    const diyaBalance = res.body.members[3];
    expect(aaravBalance.netPaise).toBeLessThan(0);
    expect(diyaBalance.netPaise).toBeGreaterThan(0);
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

  it('returns everyone to zero and settled true after all three transfers', async () => {
    const { aarav, bhavya, chetan, diya, group } = await setupGoaTrip();
    const post = (from, to, amountPaise) =>
      createAuthedAgent(aarav)
        .post(`/api/groups/${group._id}/settlements`)
        .send({ from: id(from), to: id(to), amountPaise });

    expect((await post(diya, aarav, 80000)).status).toBe(201);
    expect((await post(chetan, bhavya, 20000)).status).toBe(201);
    expect((await post(diya, bhavya, 10000)).status).toBe(201);

    const res = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      members: [
        { user: { id: id(aarav), name: 'Aarav' }, netPaise: 0 },
        { user: { id: id(bhavya), name: 'Bhavya' }, netPaise: 0 },
        { user: { id: id(chetan), name: 'Chetan' }, netPaise: 0 },
        { user: { id: id(diya), name: 'Diya' }, netPaise: 0 },
      ],
      transfers: [],
      settled: true,
    });
  });
});

describe('GET /api/groups/:groupId/settlements', () => {
  it('paginates newest first with total, page and limit', async () => {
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
    const created = [];
    for (const amountPaise of [100, 200, 300]) {
      const res = await agent
        .post(`/api/groups/${group._id}/settlements`)
        .send({ from: id(bhavya), to: id(aarav), amountPaise });
      expect(res.status).toBe(201);
      expect(res.body.note).toBeNull();
      created.push(res.body);
    }

    const page1 = await agent.get(
      `/api/groups/${group._id}/settlements?limit=2&page=1`,
    );
    expect(page1.status).toBe(200);
    expect(page1.body.page).toBe(1);
    expect(page1.body.limit).toBe(2);
    expect(page1.body.total).toBe(3);
    expect(page1.body.items.map((item) => item.id)).toEqual([
      created[2].id,
      created[1].id,
    ]);

    const page2 = await agent.get(
      `/api/groups/${group._id}/settlements?limit=2&page=2`,
    );
    expect(page2.body.items.map((item) => item.id)).toEqual([created[0].id]);

    const defaults = await agent.get(`/api/groups/${group._id}/settlements`);
    expect(defaults.status).toBe(200);
    expect(defaults.body.page).toBe(1);
    expect(defaults.body.limit).toBe(20);
    expect(defaults.body.total).toBe(3);
    expect(defaults.body.items.map((item) => item.id)).toEqual([
      created[2].id,
      created[1].id,
      created[0].id,
    ]);

    for (const query of [
      'limit=51',
      'page=0',
      'page=abc',
      'page=1000001',
      'page=1e300',
    ]) {
      const invalid = await agent.get(
        `/api/groups/${group._id}/settlements?${query}`,
      );
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('DELETE /api/settlements/:settlementId', () => {
  it('lets any member delete a settlement and reverts balances', async () => {
    const { aarav, bhavya, chetan, diya, group } = await setupGoaTrip();
    const created = await createAuthedAgent(diya)
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(diya), to: id(aarav), amountPaise: 80000 });
    expect(created.status).toBe(201);

    const res = await createAuthedAgent(bhavya).delete(
      `/api/settlements/${created.body.id}`,
    );
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const balances = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/balances`,
    );
    expect(balances.status).toBe(200);
    expect(balances.body).toEqual(goaBalances(aarav, bhavya, chetan, diya));

    const list = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/settlements`,
    );
    expect(list.status).toBe(200);
    expect(list.body).toEqual({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
    });
  });

  it('returns 404 to non-members and 404/400 for unknown or invalid ids', async () => {
    const { aarav, bhavya, diya, group } = await setupGoaTrip();
    const { user: outsider } = await createUser();
    const created = await createAuthedAgent(diya)
      .post(`/api/groups/${group._id}/settlements`)
      .send({ from: id(diya), to: id(aarav), amountPaise: 1000 });

    const nonMember = await createAuthedAgent(outsider).delete(
      `/api/settlements/${created.body.id}`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const list = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/settlements`,
    );
    expect(list.body.total).toBe(1);

    const unknown = await createAuthedAgent(aarav).delete(
      `/api/settlements/${new mongoose.Types.ObjectId()}`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('SETTLEMENT_NOT_FOUND');

    const invalid = await createAuthedAgent(aarav).delete(
      '/api/settlements/not-an-id',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details).toEqual([
      expect.objectContaining({ path: 'params.settlementId' }),
    ]);

    const unauthenticated = await createAgent().delete(
      `/api/settlements/${created.body.id}`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});
