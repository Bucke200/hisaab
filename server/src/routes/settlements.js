import { Router } from 'express';
import { deleteSettlement } from '../controllers/settlementController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { deleteSettlementSchema } from '../validators/settlement.js';

const router = Router();

router.use(requireAuth);

router.delete(
  '/:settlementId',
  validate(deleteSettlementSchema),
  deleteSettlement,
);

export default router;
