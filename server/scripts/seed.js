const DEMO_PASSWORD = 'demo1234';
const DAY_MS = 24 * 60 * 60 * 1000;

const DEMO_USERS = [
  { name: 'Aarav', email: 'aarav@demo.in' },
  { name: 'Bhavya', email: 'bhavya@demo.in' },
  { name: 'Chetan', email: 'chetan@demo.in' },
  { name: 'Diya', email: 'diya@demo.in' },
];

function assertSeedAllowed() {
  if (
    process.env.NODE_ENV === 'production' &&
    !process.argv.includes('--force')
  ) {
    throw new Error(
      'Refusing to seed the database in production. Pass --force to override.',
    );
  }
}

async function seed() {
  // Check the production guard before importing dotenv, env.js (which validates
  // MONGODB_URI/JWT_SECRET) or any model, then check again once .env is loaded.
  assertSeedAllowed();
  await import('dotenv/config');
  assertSeedAllowed();

  const [
    { default: bcrypt },
    { default: env },
    { connectDb, disconnectDb },
    { default: Expense },
    { default: Group },
    { default: Settlement },
    { default: User },
  ] = await Promise.all([
    import('bcryptjs'),
    import('../src/config/env.js'),
    import('../src/db/connect.js'),
    import('../src/models/Expense.js'),
    import('../src/models/Group.js'),
    import('../src/models/Settlement.js'),
    import('../src/models/User.js'),
  ]);

  await connectDb(env.MONGODB_URI);
  try {
    await Promise.all([
      User.deleteMany({}),
      Group.deleteMany({}),
      Expense.deleteMany({}),
      Settlement.deleteMany({}),
    ]);
    await Promise.all([
      User.syncIndexes(),
      Group.syncIndexes(),
      Expense.syncIndexes(),
      Settlement.syncIndexes(),
    ]);

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const [aarav, bhavya, chetan, diya] = await User.create(
      DEMO_USERS.map((user) => ({ ...user, passwordHash })),
    );

    const group = await Group.create({
      name: 'Goa trip',
      members: [aarav._id, bhavya._id, chetan._id, diya._id],
      createdBy: aarav._id,
    });

    const now = Date.now();
    await Expense.create([
      {
        group: group._id,
        description: 'Dinner',
        category: 'food',
        amountPaise: 120000,
        paidBy: aarav._id,
        splitType: 'equal',
        splits: [aarav, bhavya, chetan, diya].map((user) => ({
          user: user._id,
          amountPaise: 30000,
          input: null,
        })),
        date: new Date(now - 2 * DAY_MS),
        createdBy: aarav._id,
        updatedBy: null,
      },
      {
        group: group._id,
        description: 'Cab',
        category: 'transport',
        amountPaise: 90000,
        paidBy: bhavya._id,
        splitType: 'equal',
        splits: [bhavya, chetan, diya].map((user) => ({
          user: user._id,
          amountPaise: 30000,
          input: null,
        })),
        date: new Date(now - DAY_MS),
        createdBy: aarav._id,
        updatedBy: null,
      },
      {
        group: group._id,
        description: 'Snacks',
        category: 'food',
        amountPaise: 40000,
        paidBy: chetan._id,
        splitType: 'exact',
        splits: [
          { user: aarav._id, amountPaise: 10000, input: 10000 },
          { user: diya._id, amountPaise: 30000, input: 30000 },
        ],
        date: new Date(now - 60 * 60 * 1000),
        createdBy: aarav._id,
        updatedBy: null,
      },
    ]);

    console.log('Seeded 4 demo users and "Goa trip" with 3 expenses.');
    console.log('Demo login: aarav@demo.in / demo1234');
  } finally {
    await disconnectDb();
  }
}

seed().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
