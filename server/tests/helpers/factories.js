import bcrypt from 'bcryptjs';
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
