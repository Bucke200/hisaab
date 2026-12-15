import rateLimit from 'express-rate-limit';
import env from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const WINDOW_MS = 15 * 60 * 1000;

function clientIp(req) {
  const source = env.RATE_LIMIT_IP_SOURCE;
  if (source && source !== 'ip') {
    const headerValue = req.get(source);
    if (headerValue && headerValue.trim()) return headerValue.trim();
  }
  return req.ip ?? 'unknown';
}

function clientEmail(req) {
  const raw = req.body?.email;
  if (typeof raw !== 'string') return 'unknown';
  const email = raw.trim().toLowerCase();
  return email || 'unknown';
}

function handleRateLimited(req, res, next) {
  next(
    new ApiError(
      429,
      'RATE_LIMITED',
      'Too many requests, please try again later',
    ),
  );
}

export const authIpLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `ip:${clientIp(req)}`,
  handler: handleRateLimited,
});

export const authEmailLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `email:${clientEmail(req)}`,
  handler: handleRateLimited,
});
