import { Router } from 'express';
import { login, logout, me, register } from '../controllers/authController.js';
import { authEmailLimiter, authIpLimiter } from '../middleware/rateLimits.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validators/auth.js';

const router = Router();

router.post(
  '/register',
  authIpLimiter,
  authEmailLimiter,
  validate(registerSchema),
  register,
);

router.post(
  '/login',
  authIpLimiter,
  authEmailLimiter,
  validate(loginSchema),
  login,
);

router.post('/logout', requireAuth, logout);

router.get('/me', requireAuth, me);

export default router;
