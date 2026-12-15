import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { isObjectIdString } from '../utils/objectId.js';

const BCRYPT_ROUNDS = 10;
// Fixed bcrypt hash compared against when no account matches the email, so
// unknown-email and wrong-password logins take about the same time.
const DUMMY_PASSWORD_HASH =
  '$2a$10$lqc8pWm8Z1oWPg8dAL2msORpEwnFyGmegjVU.7b/UWfkTP8B.qA26';

function issueSession(user) {
  const token = jwt.sign({ sub: String(user._id) }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN,
  });
  const decoded = jwt.decode(token);
  const maxAgeMs =
    decoded && typeof decoded === 'object' && typeof decoded.exp === 'number'
      ? Math.max(0, decoded.exp * 1000 - Date.now())
      : 0;
  return { token, maxAgeMs };
}

export async function registerUser({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  const { token, maxAgeMs } = issueSession(user);
  return { user, token, maxAgeMs };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordHash = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const matches = await bcrypt.compare(password, passwordHash);
  if (!user || !matches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  const { token, maxAgeMs } = issueSession(user);
  return { user, token, maxAgeMs };
}

export async function getCurrentUser(userId) {
  if (!isObjectIdString(userId)) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid token');
  }
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid token');
  }
  return user;
}
