import env from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../middleware/requireAuth.js';
import * as authService from '../services/authService.js';

function cookieBaseOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
  };
}

export async function register(req, res) {
  const { user, token, maxAgeMs } = await authService.registerUser(
    req.valid.body,
  );
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieBaseOptions(),
    maxAge: maxAgeMs,
  });
  res.status(201).json({ user });
}

export async function login(req, res) {
  const { user, token, maxAgeMs } = await authService.loginUser(req.valid.body);
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieBaseOptions(),
    maxAge: maxAgeMs,
  });
  res.status(200).json({ user });
}

export async function logout(req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, cookieBaseOptions());
  res.status(204).end();
}

export async function me(req, res) {
  const user = await authService.getCurrentUser(req.userId);
  res.status(200).json({ user });
}
