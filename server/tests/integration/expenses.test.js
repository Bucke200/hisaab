import mongoose from 'mongoose';
import { authIpLimiter } from '../../src/middleware/rateLimits.js';
import Expense from '../../src/models/Expense.js';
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
      category: null,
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

  it('rejects exact split participant values above ₹1 crore', async () => {
    const { aarav, group, agent } = await setupGroup();
    for (const value of [2_000_000_000, 1e308]) {
      const res = await postExpense(agent, group, {
        description: 'Hotel',
        amountPaise: 150000,
        paidBy: id(aarav),
        splitType: 'exact',
        participants: [{ user: id(aarav), value }],
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'body.participants.0.value' }),
        ]),
      );
    }
  });

  it('rejects impossible calendar dates and accepts real leap and non-leap dates', async () => {
    const { aarav, group, agent } = await setupGroup();

    for (const date of ['2026-02-30T00:00:00Z', '2026-02-29T00:00:00Z']) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav], { date }),
      );
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'body.date' }),
        ]),
      );
    }

    for (const date of ['2024-02-29T00:00:00Z', '2026-02-28T00:00:00Z']) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav], { date }),
      );
      expect(res.status).toBe(201);
      expect(res.body.date).toBe(new Date(date).toISOString());
    }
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
    for (const query of [
      'limit=51',
      'page=0',
      'page=abc',
      'limit=0',
      'page=1000001',
      'page=1e300',
    ]) {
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

describe('F11 expense categories', () => {
  it('creates expenses with any allowed category and stores omitted or null categories as unset', async () => {
    const { aarav, group, agent } = await setupGroup();

    for (const category of [
      'food',
      'transport',
      'stay',
      'activities',
      'shopping',
      'other',
    ]) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav], { category }),
      );
      expect(res.status).toBe(201);
      expect(res.body.category).toBe(category);
    }

    const withCategory = await postExpense(
      agent,
      group,
      equalPayload([aarav], { description: 'Dinner', category: 'food' }),
    );
    expect(withCategory.status).toBe(201);
    expect(withCategory.body.category).toBe('food');
    const storedWithCategory = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(withCategory.body.id),
    });
    expect(storedWithCategory.category).toBe('food');

    const omitted = await postExpense(agent, group, equalPayload([aarav]));
    expect(omitted.status).toBe(201);
    expect(omitted.body.category).toBeNull();
    const storedOmitted = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(omitted.body.id),
    });
    expect(storedOmitted.category).toBeUndefined();

    const explicitNull = await postExpense(
      agent,
      group,
      equalPayload([aarav], { category: null }),
    );
    expect(explicitNull.status).toBe(201);
    expect(explicitNull.body.category).toBeNull();
    const storedExplicitNull = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(explicitNull.body.id),
    });
    expect(storedExplicitNull.category).toBeUndefined();

    const fetched = await agent.get(`/api/expenses/${withCategory.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.category).toBe('food');
  });

  it('rejects an unknown category with 400 VALIDATION_ERROR on create and PATCH', async () => {
    const { aarav, group, agent } = await setupGroup();

    const create = await postExpense(
      agent,
      group,
      equalPayload([aarav], { category: 'groceries' }),
    );
    expect(create.status).toBe(400);
    expect(create.body.error.code).toBe('VALIDATION_ERROR');
    expect(create.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'body.category' }),
      ]),
    );

    const created = await postExpense(
      agent,
      group,
      equalPayload([aarav], { category: 'food' }),
    );
    expect(created.status).toBe(201);

    const invalidPatch = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav], { category: 'car' }));
    expect(invalidPatch.status).toBe(400);
    expect(invalidPatch.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidPatch.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'body.category' }),
      ]),
    );
  });

  it('PATCH replaces the category and clears it when null or omitted', async () => {
    const { aarav, bhavya, group, agent } = await setupGroup();
    const created = await postExpense(
      agent,
      group,
      equalPayload([aarav], { category: 'food' }),
    );
    expect(created.status).toBe(201);

    const patched = await createAuthedAgent(bhavya)
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav], { category: 'transport' }));
    expect(patched.status).toBe(200);
    expect(patched.body.category).toBe('transport');
    const storedPatched = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(created.body.id),
    });
    expect(storedPatched.category).toBe('transport');

    const clearedWithNull = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav], { category: null }));
    expect(clearedWithNull.status).toBe(200);
    expect(clearedWithNull.body.category).toBeNull();
    const storedClearedNull = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(created.body.id),
    });
    expect(storedClearedNull.category).toBeUndefined();

    const reset = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav], { category: 'stay' }));
    expect(reset.status).toBe(200);
    expect(reset.body.category).toBe('stay');

    const clearedByOmission = await agent
      .patch(`/api/expenses/${created.body.id}`)
      .send(equalPayload([aarav]));
    expect(clearedByOmission.status).toBe(200);
    expect(clearedByOmission.body.category).toBeNull();
    const storedClearedOmission = await Expense.collection.findOne({
      _id: new mongoose.Types.ObjectId(created.body.id),
    });
    expect(storedClearedOmission.category).toBeUndefined();
  });
});

describe('GET /api/groups/:groupId/expenses/totals', () => {
  it('returns per-category totals only for the group, sorted by total desc, null last, category asc', async () => {
    const { aarav, bhavya, chetan, diya, group, agent } = await setupGroup();
    const expenses = [
      { description: 'Dinner', amountPaise: 120000, category: 'food' },
      { description: 'Cab', amountPaise: 90000, category: 'transport' },
      { description: 'Snacks', amountPaise: 40000, category: 'food' },
      { description: 'Kayak', amountPaise: 40000, category: 'activities' },
      { description: 'Hostel', amountPaise: 40000, category: 'stay' },
      { description: 'Misc', amountPaise: 40000 },
    ];
    for (const expense of expenses) {
      const res = await postExpense(
        agent,
        group,
        equalPayload([aarav, bhavya, chetan, diya], expense),
      );
      expect(res.status).toBe(201);
    }

    const otherGroup = await createGroup({
      name: 'Other group',
      creator: aarav,
    });
    const otherExpense = await postExpense(
      agent,
      otherGroup,
      equalPayload([aarav], {
        description: 'Other shopping',
        amountPaise: 999900,
        category: 'shopping',
      }),
    );
    expect(otherExpense.status).toBe(201);

    const res = await createAuthedAgent(bhavya).get(
      `/api/groups/${group._id}/expenses/totals`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totalPaise: 370000,
      count: 6,
      categories: [
        { category: 'food', totalPaise: 160000, count: 2 },
        { category: 'transport', totalPaise: 90000, count: 1 },
        { category: 'activities', totalPaise: 40000, count: 1 },
        { category: 'stay', totalPaise: 40000, count: 1 },
        { category: null, totalPaise: 40000, count: 1 },
      ],
    });
  });

  it('returns zero totals and no buckets for an empty group', async () => {
    const { group, agent } = await setupGroup();
    const res = await agent.get(`/api/groups/${group._id}/expenses/totals`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ totalPaise: 0, count: 0, categories: [] });
  });

  it('returns 404 to non-members, 404 for unknown groups and validates ids and auth', async () => {
    const { aarav, group } = await setupGroup();
    const { user: outsider } = await createUser();
    const outsiderAgent = createAuthedAgent(outsider);
    const memberAgent = createAuthedAgent(aarav);

    const nonMember = await outsiderAgent.get(
      `/api/groups/${group._id}/expenses/totals`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknown = await memberAgent.get(
      `/api/groups/${new mongoose.Types.ObjectId()}/expenses/totals`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('GROUP_NOT_FOUND');

    const invalid = await memberAgent.get(
      '/api/groups/not-an-id/expenses/totals',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const unauthenticated = await createAgent().get(
      `/api/groups/${group._id}/expenses/totals`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});

describe('GET /api/groups/:groupId/expenses/export', () => {
  const CSV_HEADER =
    'id,date,description,category,amountPaise,amountRupees,paidBy,splitType,splits,createdBy,updatedBy';

  it('returns CSV with headers, slug filename, 11 columns and formatted amounts', async () => {
    const { aarav, bhavya, chetan, group, agent } = await setupGroup();
    const date = new Date(Date.now() - HOUR_MS).toISOString();
    const payload = {
      description: 'Hotel',
      amountPaise: 150000,
      paidBy: id(aarav),
      splitType: 'exact',
      participants: [
        { user: id(aarav), value: 70000 },
        { user: id(bhavya), value: 50000 },
        { user: id(chetan), value: 30000 },
      ],
      date,
      category: 'food',
    };
    const created = await postExpense(agent, group, payload);
    expect(created.status).toBe(201);

    const patched = await createAuthedAgent(bhavya)
      .patch(`/api/expenses/${created.body.id}`)
      .send({ ...payload, description: 'Hotel stay', category: 'stay' });
    expect(patched.status).toBe(200);

    const olderDate = new Date(Date.now() - 2 * HOUR_MS).toISOString();
    const penny = await postExpense(
      agent,
      group,
      equalPayload([aarav], {
        description: 'Penny',
        amountPaise: 5,
        date: olderDate,
      }),
    );
    expect(penny.status).toBe(201);

    const res = await createAuthedAgent(chetan).get(
      `/api/groups/${group._id}/expenses/export`,
    );
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="goa-trip-expenses.csv"',
    );

    const lines = res.text.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(CSV_HEADER);
    expect(lines[0].split(',')).toEqual([
      'id',
      'date',
      'description',
      'category',
      'amountPaise',
      'amountRupees',
      'paidBy',
      'splitType',
      'splits',
      'createdBy',
      'updatedBy',
    ]);
    expect(lines[1]).toBe(
      `${created.body.id},${date},Hotel stay,stay,150000,1500.00,Aarav,exact,Aarav:700.00; Bhavya:500.00; Chetan:300.00,Aarav,Bhavya`,
    );
    expect(lines[2]).toBe(
      `${penny.body.id},${olderDate},Penny,,5,0.05,Aarav,equal,Aarav:0.05,Aarav,`,
    );
  });

  it('escapes commas, quotes and newlines per RFC 4180 and slugs the group name', async () => {
    const { user: jane } = await createUser({
      name: 'Doe, Jane',
      email: 'jane@example.com',
    });
    const { user: bhavya } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });
    const group = await createGroup({
      name: 'Goa, "Trip"',
      creator: jane,
      members: [bhavya],
    });
    const agent = createAuthedAgent(jane);
    const date = new Date(Date.now() - HOUR_MS).toISOString();
    const created = await postExpense(
      agent,
      group,
      equalPayload([jane, bhavya], {
        description: 'Dinner, "special"\nwith friends',
        amountPaise: 120000,
        date,
        category: 'food',
      }),
    );
    expect(created.status).toBe(201);

    const res = await agent.get(`/api/groups/${group._id}/expenses/export`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="goa-trip-expenses.csv"',
    );
    const expectedRow = [
      created.body.id,
      date,
      '"Dinner, ""special""\nwith friends"',
      'food',
      '120000',
      '1200.00',
      '"Doe, Jane"',
      'equal',
      '"Doe, Jane:600.00; Bhavya:600.00"',
      '"Doe, Jane"',
      '',
    ].join(',');
    expect(res.text).toBe(`${CSV_HEADER}\r\n${expectedRow}`);
  });

  it('neutralises spreadsheet formulas in descriptions and leaves normal text unchanged', async () => {
    const { aarav, group, agent } = await setupGroup();
    const olderDate = new Date(Date.now() - 2 * HOUR_MS).toISOString();
    const newerDate = new Date(Date.now() - HOUR_MS).toISOString();

    const normal = await postExpense(
      agent,
      group,
      equalPayload([aarav], { description: 'Normal dinner', date: olderDate }),
    );
    expect(normal.status).toBe(201);

    const formula = await postExpense(
      agent,
      group,
      equalPayload([aarav], {
        description: '=HYPERLINK("http://evil","click")',
        date: newerDate,
      }),
    );
    expect(formula.status).toBe(201);

    const res = await agent.get(`/api/groups/${group._id}/expenses/export`);
    expect(res.status).toBe(200);
    const expectedRows = [
      [
        formula.body.id,
        newerDate,
        '"\'=HYPERLINK(""http://evil"",""click"")"',
        '',
        '120000',
        '1200.00',
        'Aarav',
        'equal',
        'Aarav:1200.00',
        'Aarav',
        '',
      ].join(','),
      [
        normal.body.id,
        olderDate,
        'Normal dinner',
        '',
        '120000',
        '1200.00',
        'Aarav',
        'equal',
        'Aarav:1200.00',
        'Aarav',
        '',
      ].join(','),
    ];
    expect(res.text).toBe([CSV_HEADER, ...expectedRows].join('\r\n'));
  });

  it('neutralises formula-like member names in paidBy, splits and createdBy', async () => {
    const { user: mallory } = await createUser({
      name: '=Mallory',
      email: 'mallory@example.com',
    });
    const { user: eve } = await createUser({
      name: '@Eve',
      email: 'eve@example.com',
    });
    const group = await createGroup({
      name: 'Formula names',
      creator: mallory,
      members: [eve],
    });
    const agent = createAuthedAgent(mallory);
    const date = new Date(Date.now() - HOUR_MS).toISOString();

    const created = await postExpense(agent, group, {
      description: 'Plain dinner',
      amountPaise: 10000,
      paidBy: id(eve),
      splitType: 'equal',
      participants: [{ user: id(eve) }, { user: id(mallory) }],
      date,
    });
    expect(created.status).toBe(201);

    const res = await agent.get(`/api/groups/${group._id}/expenses/export`);
    expect(res.status).toBe(200);
    const lines = res.text.split('\r\n');
    expect(lines).toHaveLength(2);
    const expectedRow = [
      created.body.id,
      date,
      'Plain dinner',
      '',
      '10000',
      '100.00',
      "'@Eve",
      'equal',
      "'@Eve:50.00; =Mallory:50.00",
      "'=Mallory",
      '',
    ].join(',');
    expect(lines[1]).toBe(expectedRow);
  });

  it('returns only the header for an empty group and falls back to the group slug', async () => {
    const { user: aarav } = await createUser({
      name: 'Aarav',
      email: 'aarav@example.com',
    });
    const group = await createGroup({ name: '!!!', creator: aarav });
    const res = await createAuthedAgent(aarav).get(
      `/api/groups/${group._id}/expenses/export`,
    );
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="group-expenses.csv"',
    );
    expect(res.text).toBe(CSV_HEADER);
  });

  it('exports more than 50 rows unpaginated, newest first', async () => {
    const { aarav, group, agent } = await setupGroup();
    const base = Date.now() - 100 * HOUR_MS;
    const docs = Array.from({ length: 55 }, (_, index) => {
      const number = index + 1;
      return {
        group: group._id,
        description: `Expense ${number}`,
        amountPaise: 1000 + number,
        paidBy: aarav._id,
        splitType: 'equal',
        splits: [{ user: aarav._id, amountPaise: 1000 + number, input: null }],
        category: number % 2 === 0 ? 'food' : undefined,
        date: new Date(base + number * HOUR_MS),
        createdBy: aarav._id,
        updatedBy: null,
      };
    });
    await Expense.create(docs);

    const res = await agent.get(`/api/groups/${group._id}/expenses/export`);
    expect(res.status).toBe(200);
    const lines = res.text.split('\r\n');
    expect(lines).toHaveLength(56);
    expect(lines[0]).toBe(CSV_HEADER);
    const rows = lines.slice(1).map((line) => line.split(','));
    expect(rows.every((row) => row.length === 11)).toBe(true);
    expect(rows.map((row) => row[2])).toEqual(
      Array.from({ length: 55 }, (_, index) => `Expense ${55 - index}`),
    );
  });

  it('returns 404 to non-members, 404 for unknown groups and validates ids and auth', async () => {
    const { aarav, group } = await setupGroup();
    const { user: outsider } = await createUser();
    const outsiderAgent = createAuthedAgent(outsider);
    const memberAgent = createAuthedAgent(aarav);

    const nonMember = await outsiderAgent.get(
      `/api/groups/${group._id}/expenses/export`,
    );
    expect(nonMember.status).toBe(404);
    expect(nonMember.body.error.code).toBe('GROUP_NOT_FOUND');

    const unknown = await memberAgent.get(
      `/api/groups/${new mongoose.Types.ObjectId()}/expenses/export`,
    );
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('GROUP_NOT_FOUND');

    const invalid = await memberAgent.get(
      '/api/groups/not-an-id/expenses/export',
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const unauthenticated = await createAgent().get(
      `/api/groups/${group._id}/expenses/export`,
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe('AUTH_REQUIRED');
  });
});
