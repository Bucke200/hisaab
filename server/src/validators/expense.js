import { z } from 'zod';
import { EXPENSE_CATEGORIES } from '../models/Expense.js';
import { objectIdSchema } from './group.js';

const MAX_AMOUNT_PAISE = 1_000_000_000;
const MAX_PARTICIPANTS = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const CALENDAR_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

function isRealCalendarDate(value) {
  const match = CALENDAR_DATE_PREFIX.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const dateSchema = z
  .string()
  .datetime({ offset: true, message: 'Invalid date' })
  .refine(isRealCalendarDate, { message: 'Invalid date' })
  .transform((value) => new Date(value))
  .refine((value) => value.getTime() <= Date.now() + DAY_MS, {
    message: 'Date cannot be more than 1 day in the future',
  });

const equalParticipantSchema = z.object({
  user: objectIdSchema,
  value: z.never().optional(),
});

const exactParticipantSchema = z.object({
  user: objectIdSchema,
  value: z
    .number()
    .int('Exact amount must be a whole number of paise')
    .min(1, 'Exact amount must be at least 1 paisa')
    .max(MAX_AMOUNT_PAISE, 'Exact amount must be at most ₹1 crore'),
});

const percentageParticipantSchema = z.object({
  user: objectIdSchema,
  value: z
    .number()
    .int('Percentage must be a whole number of basis points')
    .min(1, 'Percentage must be at least 0.01%')
    .max(10000, 'Percentage must be at most 100%'),
});

function uniqueParticipants(participantSchema) {
  return z
    .array(participantSchema)
    .min(1, 'At least one participant is required')
    .max(MAX_PARTICIPANTS, 'At most 50 participants are allowed')
    .refine(
      (participants) =>
        new Set(participants.map((participant) => participant.user)).size ===
        participants.length,
      { message: 'Participants must be unique' },
    );
}

const baseExpenseShape = {
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(120, 'Description must be at most 120 characters'),
  amountPaise: z
    .number()
    .int('Amount must be a whole number of paise')
    .min(1, 'Amount must be at least 1 paisa')
    .max(MAX_AMOUNT_PAISE, 'Amount must be at most ₹1 crore'),
  paidBy: objectIdSchema,
  category: z.enum(EXPENSE_CATEGORIES).nullable().optional(),
  date: dateSchema.optional(),
};

const equalExpenseSchema = z.object({
  ...baseExpenseShape,
  splitType: z.literal('equal'),
  participants: uniqueParticipants(equalParticipantSchema),
});

const exactExpenseSchema = z.object({
  ...baseExpenseShape,
  splitType: z.literal('exact'),
  participants: uniqueParticipants(exactParticipantSchema),
});

const percentageExpenseSchema = z.object({
  ...baseExpenseShape,
  splitType: z.literal('percentage'),
  participants: uniqueParticipants(percentageParticipantSchema).refine(
    (participants) =>
      participants.reduce((sum, participant) => sum + participant.value, 0) ===
      10000,
    { message: 'Percentages must add up to 100%' },
  ),
});

export const expenseBodySchema = z.discriminatedUnion('splitType', [
  equalExpenseSchema,
  exactExpenseSchema,
  percentageExpenseSchema,
]);

export const listExpensesSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
  query: paginationQuerySchema,
});

export const createExpenseSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
  body: expenseBodySchema,
});

export const expenseParamsSchema = z.object({
  params: z.object({
    expenseId: objectIdSchema,
  }),
});

export const updateExpenseSchema = z.object({
  params: z.object({
    expenseId: objectIdSchema,
  }),
  body: expenseBodySchema,
});
