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
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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

async function setupGroup() {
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
  return {
    aarav,
    bhavya,
    chetan,
    diya,
    users: { aarav, bhavya, chetan, diya },
    group,
    agent: createAuthedAgent(aarav),
  };
}

function equalPayload(users, overrides = {}) {
  return {
    description: 'Dinner',
    amountPaise: 120000,
    paidBy: id(users[0]),
    splitType: 'equal',
    participants: users.map((user) => ({ user: id(user) })),
    ...overrides,
  };
}

function postExpense(agent, group, payload) {
  return agent.post(`/api/groups/${group._id}/expenses`).send(payload);
}

describe('POST /api/groups/:groupId/expenses', () => {
  it('creates an equal expense with splits summing to the total', async () => {
    const { aarav, bhavya, chetan, diya, group, agent } = await setupGroup();
    const date = new Date(Date.now() - HOUR_MS).toISOString();

    const res = await postExpense(
      agent,
      group,
      equalPayload([aarav, bhavya, chetan, diya], {
        description: '  Dinner  ',
        date,
      }),
    );

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      group: String(group._id),
      description: 'Dinner',
      amountPaise: 120000,
      paidBy: { id: id(aarav), name: 'Aarav' },
      splitType: 'equal',
      splits: [
        {
          user: { id: id(aarav), name: 'Aarav' },
          amountPaise: 30000,
          input: null,
        },
        {
          user: { id: id(bhavya), name: 'Bhavya' },
          amountPaise: 30000,
          input: null,
        },
        {
          user: { id: id(chetan), name: 'Chetan' },
          amountPaise: 30000,
          input: null,
        },
        {
          user: { id: id(diya), name: 'Diya' },
          amountPaise: 30000,
          input: null,
        },
      ],
      date,
      createdBy: { id: id(aarav), name: 'Aarav' },
      updatedBy: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(res.body._id).toBeUndefined();
    expect(res.body.splits[0]._id).toBeUndefined();
    expect(
      res.body.splits.reduce((sum, split) => sum + split.amountPaise, 0),
    ).toBe(120000);
  });

  it('splits ₹100 equally among three with largest-remainder shares (A2)', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const res = await postExpense(
      agent,
      group,
      equalPayload([aarav, bhavya, chetan], { amountPaise: 10000 }),
    );

    expect(res.status).toBe(201);
    const shares = res.body.splits.map((split) => split.amountPaise);
    expect(shares.reduce((sum, amount) => sum + amount, 0)).toBe(10000);
    expect([...shares].sort()).toEqual([3333, 3333, 3334]);
    expect(res.body.splits.every((split) => split.input === null)).toBe(true);
  });

  it('accepts an exact split that adds up (A3 passing example)', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const res = await postExpense(agent, group, {
      description: 'Hotel',
      amountPaise: 150000,
      paidBy: id(aarav),
      splitType: 'exact',
      participants: [
        { user: id(aarav), value: 70000 },
        { user: id(bhavya), value: 50000 },
        { user: id(chetan), value: 30000 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.splits).toEqual([
      {
        user: { id: id(aarav), name: 'Aarav' },
        amountPaise: 70000,
        input: 70000,
      },
      {
        user: { id: id(bhavya), name: 'Bhavya' },
        amountPaise: 50000,
        input: 50000,
      },
      {
        user: { id: id(chetan), name: 'Chetan' },
        amountPaise: 30000,
        input: 30000,
      },
    ]);
  });

  it('rejects an exact split mismatch with 422 SPLIT_SUM_MISMATCH (A3)', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const res = await postExpense(agent, group, {
      description: 'Hotel',
      amountPaise: 150000,
      paidBy: id(aarav),
      splitType: 'exact',
      participants: [
        { user: id(aarav), value: 70000 },
        { user: id(bhavya), value: 50000 },
        { user: id(chetan), value: 25000 },
      ],
    });

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: {
        code: 'SPLIT_SUM_MISMATCH',
        message:
          'Split amounts add up to ₹1,450.00 but the expense is ₹1,500.00 (₹50.00 short).',
        details: { expectedPaise: 150000, actualPaise: 145000 },
      },
    });

    const list = await agent.get(`/api/groups/${group._id}/expenses`);
    expect(list.body.total).toBe(0);
  });

  it('reports an over-allocation in the SPLIT_SUM_MISMATCH message', async () => {
    const { aarav, bhavya, group, agent } = await setupGroup();
    const res = await postExpense(agent, group, {
      description: 'Hotel',
      amountPaise: 150000,
      paidBy: id(aarav),
      splitType: 'exact',
      participants: [
        { user: id(aarav), value: 80000 },
        { user: id(bhavya), value: 80000 },
      ],
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SPLIT_SUM_MISMATCH');
    expect(res.body.error.message).toBe(
      'Split amounts add up to ₹1,600.00 but the expense is ₹1,500.00 (₹100.00 over).',
    );
    expect(res.body.error.details).toEqual({
      expectedPaise: 150000,
      actualPaise: 160000,
    });
  });

  it('computes a percentage split by largest remainder (A2 example)', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const res = await postExpense(agent, group, {
      description: 'Hotel',
      amountPaise: 99999,
      paidBy: id(aarav),
      splitType: 'percentage',
      participants: [
        { user: id(aarav), value: 3333 },
        { user: id(bhavya), value: 3333 },
        { user: id(chetan), value: 3334 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.splits).toEqual([
      {
        user: { id: id(aarav), name: 'Aarav' },
        amountPaise: 33330,
        input: 3333,
      },
      {
        user: { id: id(bhavya), name: 'Bhavya' },
        amountPaise: 33330,
        input: 3333,
      },
      {
        user: { id: id(chetan), name: 'Chetan' },
        amountPaise: 33339,
        input: 3334,
      },
    ]);
    expect(
      res.body.splits.reduce((sum, split) => sum + split.amountPaise, 0),
    ).toBe(99999);
  });

  it('rejects percentages that do not sum to 10,000 basis points with 400', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const res = await postExpense(agent, group, {
      description: 'Hotel',
      amountPaise: 99999,
      paidBy: id(aarav),
      splitType: 'percentage',
      participants: [
        { user: id(aarav), value: 3333 },
        { user: id(bhavya), value: 3333 },
        { user: id(chetan), value: 3333 },
      ],
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'body.participants',
          message: 'Percentages must add up to 100%',
        }),
      ]),
    );
  });

  it('rejects duplicate participants and values on equal splits with 400', async () => {
    const { aarav, group, agent } = await setupGroup();

    const duplicate = await postExpense(
      agent,
      group,
      equalPayload([aarav], {
        participants: [{ user: id(aarav) }, { user: id(aarav) }],
      }),
    );
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error.code).toBe('VALIDATION_ERROR');
    expect(duplicate.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'body.participants',
          message: 'Participants must be unique',
        }),
      ]),
    );

    const withValue = await postExpense(
      agent,
      group,
      equalPayload([aarav], {
        participants: [{ user: id(aarav), value: 100 }],
      }),
    );
    expect(withValue.status).toBe(400);
    expect(withValue.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates amounts, descriptions, split types, dates and empty participants', async () => {
    const { aarav, group, agent } = await setupGroup();
    const cases = [
      {
        payload: equalPayload([aarav], { amountPaise: 0 }),
        path: 'body.amountPaise',
      },
      {
        payload: equalPayload([aarav], { amountPaise: 10.5 }),
        path: 'body.amountPaise',
      },
      {
        payload: equalPayload([aarav], { amountPaise: 1000000001 }),
        path: 'body.amountPaise',
      },
      {
        payload: equalPayload([aarav], { description: '   ' }),
        path: 'body.description',
      },
      {
        payload: equalPayload([aarav], { splitType: 'shares' }),
        path: 'body.splitType',
      },
      {
        payload: equalPayload([aarav], {
          date: new Date(Date.now() + 2 * DAY_MS).toISOString(),
        }),
        path: 'body.date',
      },
      {
        payload: equalPayload([aarav], { date: 'not-a-date' }),
        path: 'body.date',
      },
      {
        payload: equalPayload([aarav], { participants: [] }),
        path: 'body.participants',
      },
      {
        payload: equalPayload([aarav], { paidBy: 'not-an-id' }),
        path: 'body.paidBy',
      },
    ];

    for (const { payload, path } of cases) {
      const res = await postExpense(agent, group, payload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ path })]),
      );
    }
  });

  it('accepts a date up to one day in the future', async () => {
    const { aarav, group, agent } = await setupGroup();
    const date = new Date(Date.now() + 12 * HOUR_MS).toISOString();
    const res = await postExpense(
      agent,
      group,
      equalPayload([aarav], { date }),
    );

    expect(res.status).toBe(201);
    expect(res.body.date).toBe(date);
  });

  it('returns 422 INVALID_PARTICIPANT when the payer or a participant is not a member', async () => {
    const { aarav, bhavya, group, agent } = await setupGroup();
    const { user: outsider } = await createUser({
      name: 'Outsider',
      email: 'outsider@example.com',
    });

    const badPayer = await postExpense(
      agent,
      group,
      equalPayload([aarav], { paidBy: id(outsider) }),
    );
    expect(badPayer.status).toBe(422);
    expect(badPayer.body.error.code).toBe('INVALID_PARTICIPANT');

    const badParticipant = await postExpense(
      agent,
      group,
      equalPayload([aarav, bhavya], {
        participants: [
          { user: id(aarav) },
          { user: id(bhavya) },
          { user: id(outsider) },
        ],
      }),
    );
    expect(badParticipant.status).toBe(422);
    expect(badParticipant.body.error.code).toBe('INVALID_PARTICIPANT');
  });

  it('returns 404 GROUP_NOT_FOUND to non-members and 400 for invalid group ids', async () => {
    const { aarav, group } = await setupGroup();
    const { user: outsider } = await createUser();
    const outsiderAgent = createAuthedAgent(outsider);

    const list = await outsiderAgent.get(`/api/groups/${group._id}/expenses`);
    expect(list.status).toBe(404);
    expect(list.body.error.code).toBe('GROUP_NOT_FOUND');

    const create = await postExpense(
      outsiderAgent,
      group,
      equalPayload([aarav]),
    );
    expect(create.status).toBe(404);
    expect(create.body.error.code).toBe('GROUP_NOT_FOUND');

    const invalid = await createAuthedAgent(aarav).get(
      '/api/groups/not-an-id/expenses',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const unauthenticated = await createAgent().get(
      `/api/groups/${group._id}/expenses`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('GET /api/groups/:groupId/expenses', () => {
  it('paginates newest first with total, page and limit', async () => {
    const { aarav, group, agent } = await setupGroup();
    const now = Date.now();

    for (let index = 1; index <= 5; index += 1) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav], {
          description: `Expense ${index}`,
          amountPaise: 1000 * index,
          date: new Date(now - (6 - index) * HOUR_MS).toISOString(),
        }),
      );
      expect(res.status).toBe(201);
    }

    const page1 = await agent.get(
      `/api/groups/${group._id}/expenses?limit=2&page=1`,
    );
    expect(page1.status).toBe(200);
    expect(page1.body.page).toBe(1);
    expect(page1.body.limit).toBe(2);
    expect(page1.body.total).toBe(5);
    expect(page1.body.items.map((item) => item.description)).toEqual([
      'Expense 5',
      'Expense 4',
    ]);

    const page2 = await agent.get(
      `/api/groups/${group._id}/expenses?limit=2&page=2`,
    );
    expect(page2.body.items.map((item) => item.description)).toEqual([
      'Expense 3',
      'Expense 2',
    ]);

    const page3 = await agent.get(
      `/api/groups/${group._id}/expenses?limit=2&page=3`,
    );
    expect(page3.body.items.map((item) => item.description)).toEqual([
      'Expense 1',
    ]);

    const page4 = await agent.get(
      `/api/groups/${group._id}/expenses?limit=2&page=4`,
    );
    expect(page4.body.items).toEqual([]);
    expect(page4.body.total).toBe(5);

    const defaults = await agent.get(`/api/groups/${group._id}/expenses`);
    expect(defaults.status).toBe(200);
    expect(defaults.body.page).toBe(1);
    expect(defaults.body.limit).toBe(20);
    expect(defaults.body.total).toBe(5);
    expect(defaults.body.items).toHaveLength(5);
    expect(defaults.body.items.map((item) => item.description)).toEqual([
      'Expense 5',
      'Expense 4',
      'Expense 3',
      'Expense 2',
      'Expense 1',
    ]);
  });

  it('breaks date ties by id descending', async () => {
    const { aarav, group, agent } = await setupGroup();
    const date = new Date(Date.now() - HOUR_MS).toISOString();

    for (const description of ['First', 'Second']) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav], { description, date }),
      );
      expect(res.status).toBe(201);
    }

    const res = await agent.get(`/api/groups/${group._id}/expenses`);
    expect(res.body.items.map((item) => item.description)).toEqual([
      'Second',
      'First',
    ]);
  });

  it('validates page and limit query parameters', async () => {
    const { group, agent } = await setupGroup();
    for (const query of ['limit=51', 'page=0', 'page=abc', 'limit=0']) {
      const res = await agent.get(`/api/groups/${group._id}/expenses?${query}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('GET /api/expenses/:expenseId', () => {
  it('returns the expense to any member with populated users', async () => {
    const { aarav, bhavya, group, agent } = await setupGroup();
    const created = await postExpense(
      agent,
      group,
      equalPayload([aarav, bhavya]),
    );
    expect(created.status).toBe(201);

    const res = await createAuthedAgent(bhavya).get(
      `/api/expenses/${created.body.id}`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual(created.body);
  });

  it('returns 404 to non-members, 404 for unknown ids and 400 for invalid ids', async () => {
    const { aarav, group, agent } = await setupGroup();
    const { user: outsider } = await createUser();
    const created = await postExpense(agent, group, equalPayload([aarav]));

    const nonMember = await createAuthedAgent(outsider).get(
      `/api/expenses/${created.body.id}`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknown = await agent.get(
      `/api/expenses/${new mongoose.Types.ObjectId()}`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EXPENSE_NOT_FOUND');

    const invalid = await agent.get('/api/expenses/not-an-id');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details).toEqual([
      expect.objectContaining({ path: 'params.expenseId' }),
    ]);

    const unauthenticated = await createAgent().get(
      `/api/expenses/${created.body.id}`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('PATCH /api/expenses/:expenseId', () => {
  it('lets another member edit, recomputes splits and sets updatedBy', async () => {
    const { aarav, bhavya, chetan, diya, group, agent } = await setupGroup();
    const created = await postExpense(
      agent,
      group,
      equalPayload([aarav, bhavya, chetan, diya]),
    );
    expect(created.status).toBe(201);

    const bhavyaAgent = createAuthedAgent(bhavya);
    const res = await bhavyaAgent
      .patch(`/api/expenses/${created.body.id}`)
      .send({
        description: 'Hotel',
        amountPaise: 99999,
        paidBy: id(aarav),
        splitType: 'percentage',
        participants: [
          { user: id(aarav), value: 3333 },
          { user: id(bhavya), value: 3333 },
          { user: id(chetan), value: 3334 },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.description).toBe('Hotel');
    expect(res.body.amountPaise).toBe(99999);
    expect(res.body.splitType).toBe('percentage');
    expect(res.body.paidBy).toEqual({ id: id(aarav), name: 'Aarav' });
    expect(res.body.createdBy).toEqual({ id: id(aarav), name: 'Aarav' });
    expect(res.body.updatedBy).toEqual({ id: id(bhavya), name: 'Bhavya' });
    expect(res.body.splits).toEqual([
      {
        user: { id: id(aarav), name: 'Aarav' },
        amountPaise: 33330,
        input: 3333,
      },
      {
        user: { id: id(bhavya), name: 'Bhavya' },
        amountPaise: 33330,
        input: 3333,
      },
      {
        user: { id: id(chetan), name: 'Chetan' },
        amountPaise: 33339,
        input: 3334,
      },
    ]);
    expect(
      res.body.splits.reduce((sum, split) => sum + split.amountPaise, 0),
    ).toBe(99999);

    const creatorEdit = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send(
        equalPayload([aarav], { description: 'Snacks', amountPaise: 5000 }),
      );
    expect(creatorEdit.status).toBe(200);
    expect(creatorEdit.body.updatedBy).toEqual({
      id: id(aarav),
      name: 'Aarav',
    });
    expect(creatorEdit.body.splits).toEqual([
      {
        user: { id: id(aarav), name: 'Aarav' },
        amountPaise: 5000,
        input: null,
      },
    ]);
  });

  it('returns 404 to non-members and leaves the expense unchanged', async () => {
    const { aarav, group, agent } = await setupGroup();
    const { user: outsider } = await createUser();
    const created = await postExpense(
      agent,
      group,
      equalPayload([aarav], { description: 'Original' }),
    );

    const res = await createAuthedAgent(outsider)
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav], { description: 'Hacked' }));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('GROUP_NOT_FOUND');

    const fetched = await agent.get(`/api/expenses/${created.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.description).toBe('Original');
  });

  it('validates the body and returns 404 for unknown ids', async () => {
    const { aarav, group, agent } = await setupGroup();
    const created = await postExpense(agent, group, equalPayload([aarav]));

    const invalidBody = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send({ description: 'Only description' });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe('VALIDATION_ERROR');

    const unknown = await agent
      .patch(`/api/expenses/${new mongoose.Types.ObjectId()}`)
      .send(equalPayload([aarav]));
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EXPENSE_NOT_FOUND');
  });
});

describe('DELETE /api/expenses/:expenseId', () => {
  it('returns 204 to a member and removes the expense', async () => {
    const { aarav, bhavya, group, agent } = await setupGroup();
    const created = await postExpense(agent, group, equalPayload([aarav]));

    const res = await createAuthedAgent(bhavya).delete(
      `/api/expenses/${created.body.id}`,
    );
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const fetched = await agent.get(`/api/expenses/${created.body.id}`);
    expect(fetched.status).toBe(404);
    expect(fetched.body.error.code).toBe('EXPENSE_NOT_FOUND');

    const list = await agent.get(`/api/groups/${group._id}/expenses`);
    expect(list.body.total).toBe(0);
  });

  it('returns 404 to non-members and for unknown ids', async () => {
    const { aarav, group, agent } = await setupGroup();
    const { user: outsider } = await createUser();
    const created = await postExpense(agent, group, equalPayload([aarav]));

    const nonMember = await createAuthedAgent(outsider).delete(
      `/api/expenses/${created.body.id}`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const stillThere = await agent.get(`/api/expenses/${created.body.id}`);
    expect(stillThere.status).toBe(200);

    const unknown = await agent.delete(
      `/api/expenses/${new mongoose.Types.ObjectId()}`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EXPENSE_NOT_FOUND');
  });
});
