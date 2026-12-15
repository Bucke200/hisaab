import request from 'supertest';
import app from '../../src/app.js';

export function createAgent() {
  const rawAgent = request.agent(app);
  const withCsrf = (method) => (url) =>
    rawAgent[method](url).set('X-Requested-With', 'hisaab');

  return {
    get: withCsrf('get'),
    post: withCsrf('post'),
    patch: withCsrf('patch'),
    delete: withCsrf('delete'),
    raw: rawAgent,
  };
}

export async function loginAgent(user, password) {
  const agent = createAgent();
  const res = await agent
    .post('/api/auth/login')
    .send({ email: user.email, password });
  if (res.status !== 200) {
    throw new Error(`loginAgent failed with status ${res.status}`);
  }
  return agent;
}
