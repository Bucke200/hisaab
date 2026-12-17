import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../../src/app.js';
import env, { parseEnv } from '../../src/config/env.js';
import { createAgent } from '../helpers/agent.js';
import { createUser } from '../helpers/factories.js';
import {
  clearTestDb,
  connectTestDb,
  disconnectTestDb,
  startTestDb,
  stopTestDb,
} from '../helpers/db.js';

const USER_ID = '665f1c2e8b3e4a0012ab34cd';

function getSessionCookie(res) {
  const cookies = res.headers['set-cookie'] ?? [];
  return cookies.find((cookie) => cookie.startsWith('hisaab_token='));
}

beforeAll(async () => {
  await startTestDb();
}, 300000);

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

describe('environment validation', () => {
  it('fails fast when required secrets are missing outside test', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI/);
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/hisaab',
        JWT_SECRET: 'too-short',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('supplies safe defaults in test', () => {
    const parsed = parseEnv({ NODE_ENV: 'test' });
    expect(parsed.MONGODB_URI).toBeTruthy();
    expect(parsed.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(parsed.JWT_EXPIRES_IN).toBe('7d');
    expect(parsed.PORT).toBe(5000);
    expect(parsed.RATE_LIMIT_IP_SOURCE).toBe('ip');
    expect(parsed.RATE_LIMIT_IP_HOPS).toBe(1);
  });

  it('coerces RATE_LIMIT_IP_HOPS and rejects values below 1', () => {
    const parsed = parseEnv({ NODE_ENV: 'test', RATE_LIMIT_IP_HOPS: '2' });
    expect(parsed.RATE_LIMIT_IP_HOPS).toBe(2);
    expect(() =>
      parseEnv({ NODE_ENV: 'test', RATE_LIMIT_IP_HOPS: '0' }),
    ).toThrow(/RATE_LIMIT_IP_HOPS/);
  });

  it('validates JWT_EXPIRES_IN durations and JWT_SECRET byte length', () => {
    const base = {
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/hisaab',
    };

    expect(() =>
      parseEnv({
        ...base,
        JWT_SECRET: 'a'.repeat(32),
        JWT_EXPIRES_IN: 'garbage',
      }),
    ).toThrow(/JWT_EXPIRES_IN/);

    const ascii = parseEnv({ ...base, JWT_SECRET: 'a'.repeat(32) });
    expect(ascii.JWT_SECRET).toBe('a'.repeat(32));
    expect(ascii.JWT_EXPIRES_IN).toBe('7d');

    const multibyte = parseEnv({ ...base, JWT_SECRET: 'é'.repeat(16) });
    expect(multibyte.JWT_SECRET).toBe('é'.repeat(16));

    expect(() => parseEnv({ ...base, JWT_SECRET: 'a'.repeat(16) })).toThrow(
      /JWT_SECRET must be at least 32 bytes/,
    );
    expect(() => parseEnv({ ...base, JWT_SECRET: 'é'.repeat(15) })).toThrow(
      /JWT_SECRET must be at least 32 bytes/,
    );
  });
});

describe('POST /api/auth/register', () => {
  it('returns 201, the user, and an HttpOnly SameSite=Lax session cookie', async () => {
    const res = await createAgent().post('/api/auth/register').send({
      name: '  Aarav  ',
      email: '  Aarav@Example.COM ',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(Object.keys(res.body)).toEqual(['user']);
    expect(res.body.user).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        name: 'Aarav',
        email: 'aarav@example.com',
      }),
    );
    expect(res.body.user._id).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.token).toBeUndefined();

    const sessionCookie = getSessionCookie(res);
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/HttpOnly/);
    expect(sessionCookie).toMatch(/SameSite=Lax/);
    expect(sessionCookie).toMatch(/Path=\/api/);
    expect(sessionCookie).toMatch(/Max-Age=/);
    expect(sessionCookie).not.toMatch(/Secure/);
  });

  it('returns 409 EMAIL_TAKEN for a duplicate email', async () => {
    const agent = createAgent();
    await agent
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: 'duplicate@example.com',
        password: 'password123',
      })
      .expect(201);

    const res = await agent.post('/api/auth/register').send({
      name: 'Someone Else',
      email: 'DUPLICATE@example.com',
      password: 'password456',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns 400 VALIDATION_ERROR for a weak password with field details', async () => {
    const res = await createAgent().post('/api/auth/register').send({
      name: 'Aarav',
      email: 'weak@example.com',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('Some fields are invalid');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: 'body.password',
          message: expect.any(String),
        }),
      ]),
    );
  });

  it('rejects passwords over 72 UTF-8 bytes', async () => {
    const ascii = await createAgent()
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: 'long@example.com',
        password: 'a'.repeat(73),
      });
    expect(ascii.status).toBe(400);
    expect(ascii.body.error.code).toBe('VALIDATION_ERROR');

    const multibyte = await createAgent()
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: 'multibyte@example.com',
        password: 'é'.repeat(37),
      });
    expect(multibyte.status).toBe(400);
    expect(multibyte.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('accepts a password of exactly 72 UTF-8 bytes', async () => {
    const res = await createAgent()
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: 'exact-bytes@example.com',
        password: 'é'.repeat(36),
      });

    expect(res.status).toBe(201);
  });

  it('rejects an email longer than 254 characters', async () => {
    const res = await createAgent()
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: `${'a'.repeat(288)}@example.com`,
        password: 'password123',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'body.email' })]),
    );
  });
});

describe('POST /api/auth/login', () => {
  it('returns 200, the user, and a session cookie that authenticates /me', async () => {
    const registerAgent = createAgent();
    await registerAgent
      .post('/api/auth/register')
      .send({
        name: 'Aarav',
        email: 'login@example.com',
        password: 'password123',
      })
      .expect(201);

    const loginAgent = createAgent();
    const res = await loginAgent.post('/api/auth/login').send({
      email: 'LOGIN@example.com',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('login@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.token).toBeUndefined();

    const sessionCookie = getSessionCookie(res);
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/HttpOnly/);
    expect(sessionCookie).toMatch(/SameSite=Lax/);

    const meRes = await loginAgent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(res.body.user.id);
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    const { user } = await createUser({
      name: 'Bhavya',
      email: 'bhavya@example.com',
    });

    const wrongPassword = await createAgent()
      .post('/api/auth/login')
      .send({ email: user.email, password: 'not-the-password' });
    const unknownEmail = await createAgent()
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmail.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.body.error.message).toBe(
      unknownEmail.body.error.message,
    );
  });

  it('rejects a login password over 72 UTF-8 bytes with 400', async () => {
    const res = await createAgent()
      .post('/api/auth/login')
      .send({
        email: 'aarav@example.com',
        password: 'é'.repeat(37),
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 AUTH_REQUIRED without a session cookie', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('returns the logged-in user with a session cookie', async () => {
    const agent = createAgent();
    const registerRes = await agent.post('/api/auth/register').send({
      name: 'Chetan',
      email: 'chetan@example.com',
      password: 'password123',
    });
    expect(registerRes.status).toBe(201);

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(registerRes.body.user.id);
    expect(res.body.user.email).toBe('chetan@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('returns 401 TOKEN_EXPIRED for an expired token', async () => {
    const token = jwt.sign(
      { sub: USER_ID, exp: Math.floor(Date.now() / 1000) - 60 },
      env.JWT_SECRET,
      { algorithm: 'HS256' },
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `hisaab_token=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('returns 401 INVALID_TOKEN for an alg:none token', async () => {
    const header = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' }),
    ).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: USER_ID })).toString(
      'base64url',
    );
    const token = `${header}.${payload}.`;

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `hisaab_token=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 401 INVALID_TOKEN for a signed token whose sub is not an ObjectId', async () => {
    const token = jwt.sign({ sub: 'not-an-object-id' }, env.JWT_SECRET, {
      algorithm: 'HS256',
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `hisaab_token=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 204, clears the session cookie, and ends the session', async () => {
    const agent = createAgent();
    await agent
      .post('/api/auth/register')
      .send({
        name: 'Diya',
        email: 'diya@example.com',
        password: 'password123',
      })
      .expect(201);

    const res = await agent.post('/api/auth/logout');

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    const clearedCookie = getSessionCookie(res);
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toMatch(/hisaab_token=;/);
    expect(clearedCookie).toMatch(/Path=\/api/);
    expect(clearedCookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('returns 204 and clears the cookie without a session', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('X-Requested-With', 'hisaab');

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    const clearedCookie = getSessionCookie(res);
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toMatch(/hisaab_token=;/);
    expect(clearedCookie).toMatch(/Path=\/api/);
    expect(clearedCookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
  });

  it('returns 204 and clears the cookie with an expired token', async () => {
    const token = jwt.sign(
      { sub: USER_ID, exp: Math.floor(Date.now() / 1000) - 60 },
      env.JWT_SECRET,
      { algorithm: 'HS256' },
    );

    const res = await request(app)
      .post('/api/auth/logout')
      .set('X-Requested-With', 'hisaab')
      .set('Cookie', `hisaab_token=${token}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    const clearedCookie = getSessionCookie(res);
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toMatch(/hisaab_token=;/);
    expect(clearedCookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
  });

  it('returns 403 CSRF_HEADER_MISSING even without a session', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });
});

describe('CSRF header check', () => {
  it('returns 403 CSRF_HEADER_MISSING for POST without the header', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aarav@example.com', password: 'password123' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });

  it('returns 403 CSRF_HEADER_MISSING for a wrong header value', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ email: 'aarav@example.com', password: 'password123' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });

  it('returns 403 CSRF_HEADER_MISSING for DELETE without the header', async () => {
    const res = await request(app).delete(`/api/settlements/${USER_ID}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });
});

describe('GET /api/health', () => {
  it('returns 200 ok when the database is connected', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 503 when the database is disconnected', async () => {
    await disconnectTestDb();
    try {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(503);
      expect(res.body.db).toBe('down');
    } finally {
      await connectTestDb();
    }
  });
});

describe('error handling', () => {
  it('returns 400 MALFORMED_JSON for invalid JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'hisaab')
      .set('Content-Type', 'application/json')
      .send('{"email": "aarav@example.com",');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for bodies over 10kb', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'hisaab')
      .send({ email: 'aarav@example.com', password: 'x'.repeat(11 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns 415 UNSUPPORTED_MEDIA_TYPE for an unsupported charset', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'hisaab')
      .set('Content-Type', 'application/json; charset=utf-7')
      .send('{"email":"aarav@example.com","password":"password123"}');

    expect(res.status).toBe(415);
    expect(res.body).toEqual({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Unsupported media type',
      },
    });
  });

  it('returns 404 ROUTE_NOT_FOUND for an unknown route', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('returns 429 RATE_LIMITED on the 11th failed login for one email', async () => {
    const agent = createAgent();
    const email = 'attempts@example.com';

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const res = await agent
        .post('/api/auth/login')
        .send({ email, password: 'wrong-password' });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }

    const blocked = await agent
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');

    const otherEmail = await agent
      .post('/api/auth/login')
      .send({ email: 'other-attempts@example.com', password: 'wrong' });
    expect(otherEmail.status).toBe(401);
  }, 30000);
});
