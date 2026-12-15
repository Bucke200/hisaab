import { Router } from 'express';
import { getBalances } from '../controllers/balanceController.js';
import {
  createExpense,
  exportExpensesCsv,
  getCategoryTotals,
  listExpenses,
} from '../controllers/expenseController.js';
import {
  addMember,
  createGroup,
  getGroup,
  listGroups,
  removeMember,
} from '../controllers/groupController.js';
import {
  createSettlement,
  listSettlements,
} from '../controllers/settlementController.js';
import { loadGroupForMember } from '../middleware/loadGroupForMember.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import {
  createExpenseSchema,
  listExpensesSchema,
} from '../validators/expense.js';
import {
  addMemberSchema,
  createGroupSchema,
  groupParamsSchema,
  removeMemberSchema,
} from '../validators/group.js';
import {
  createSettlementSchema,
  listSettlementsSchema,
} from '../validators/settlement.js';

const router = Router();

router.use(requireAuth);

router.get('/', listGroups);
router.post('/', validate(createGroupSchema), createGroup);

router.get(
  '/:groupId',
  validate(groupParamsSchema),
  loadGroupForMember,
  getGroup,
);
router.post(
  '/:groupId/members',
  validate(addMemberSchema),
  loadGroupForMember,
  addMember,
);
router.delete(
  '/:groupId/members/:userId',
  validate(removeMemberSchema),
  loadGroupForMember,
  removeMember,
);

router.get(
  '/:groupId/expenses',
  validate(listExpensesSchema),
  loadGroupForMember,
  listExpenses,
);
router.post(
  '/:groupId/expenses',
  validate(createExpenseSchema),
  loadGroupForMember,
  createExpense,
);
router.get(
  '/:groupId/expenses/totals',
  validate(groupParamsSchema),
  loadGroupForMember,
  getCategoryTotals,
);
router.get(
  '/:groupId/expenses/export',
  validate(groupParamsSchema),
  loadGroupForMember,
  exportExpensesCsv,
);

router.get(
  '/:groupId/balances',
  validate(groupParamsSchema),
  loadGroupForMember,
  getBalances,
);

router.get(
  '/:groupId/settlements',
  validate(listSettlementsSchema),
  loadGroupForMember,
  listSettlements,
);
router.post(
  '/:groupId/settlements',
  validate(createSettlementSchema),
  loadGroupForMember,
  createSettlement,
);

export default router;
