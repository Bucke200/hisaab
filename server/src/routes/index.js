import { Router } from 'express';
import mongoose from 'mongoose';
import authRouter from './auth.js';
import expensesRouter from './expenses.js';
import groupsRouter from './groups.js';
import settlementsRouter from './settlements.js';

const router = Router();

router.get('/health', (req, res) => {
  if (mongoose.connection.readyState === 1) {
    return res.status(200).json({ status: 'ok', db: 'up' });
  }
  return res.status(503).json({ status: 'error', db: 'down' });
});

router.use('/auth', authRouter);
router.use('/groups', groupsRouter);
router.use('/expenses', expensesRouter);
router.use('/settlements', settlementsRouter);

export default router;
