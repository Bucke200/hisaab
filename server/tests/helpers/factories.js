import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../../src/app.js';
import env from '../../src/config/env.js';
import Group from '../../src/models/Group.js';
import User from '../../src/models/User.js';

let userCounter = 0;

export async function createUser({
  name,
  email,
  password = 'password123',
} = {}) {
  userCounter += 1;
  const finalName = name ?? `Test User ${userCounter}`;
  const finalEmail = (email ?? `user${userCounter}@example.com`).toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: finalName,
    email: finalEmail,
    passwordHash,
  });
  return { user, password };
}

export async function createUsers(count, { password = 'password123' } = {}) {
  const passwordHash = await bcrypt.hash(password, 10);
  const docs = Array.from({ length: count }, () => {
    userCounter += 1;
    return {
      name: `Test User ${userCounter}`,
      email: `user${userCounter}@example.com`,
      passwordHash,
    };
  });
  return User.insertMany(docs);
}

export async function createGroup({
  name = 'Goa trip',
  creator,
  members = [],
} = {}) {
  const owner = creator ?? (await createUser()).user;
  const toId = (member) => member._id ?? member;
  const group = await Group.create({
    name,
    members: [toId(owner), ...members.map(toId)],
    createdBy: toId(owner),
  });
  return group;
}

export function createAuthedAgent(user) {
  const token = jwt.sign({ sub: String(user._id) }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN,
  });
  const rawAgent = request.agent(app);
  const withSession = (method) => (url) =>
    rawAgent[method](url)
      .set('X-Requested-With', 'hisaab')
      .set('Cookie', `hisaab_token=${token}`);

  return {
    get: withSession('get'),
    post: withSession('post'),
    patch: withSession('patch'),
    delete: withSession('delete'),
    raw: rawAgent,
  };
}
