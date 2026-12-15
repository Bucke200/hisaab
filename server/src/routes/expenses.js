import { Router } from 'express';
import {
  deleteExpense,
  getExpense,
  updateExpense,
} from '../controllers/expenseController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import {
  expenseParamsSchema,
  updateExpenseSchema,
} from '../validators/expense.js';

const router = Router();

router.use(requireAuth);

router.get('/:expenseId', validate(expenseParamsSchema), getExpense);
router.patch('/:expenseId', validate(updateExpenseSchema), updateExpense);
router.delete('/:expenseId', validate(expenseParamsSchema), deleteExpense);

export default router;
