import { z } from 'zod';
import { objectIdSchema } from './group.js';

const MAX_AMOUNT_PAISE = 1_000_000_000;

export const createSettlementSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
  body: z
    .object({
      from: objectIdSchema,
      to: objectIdSchema,
      amountPaise: z
        .number()
        .int('Amount must be a whole number of paise')
        .min(1, 'Amount must be at least 1 paisa')
        .max(MAX_AMOUNT_PAISE, 'Amount must be at most ₹1 crore'),
      note: z
        .string()
        .trim()
        .max(120, 'Note must be at most 120 characters')
        .optional(),
    })
    .refine((data) => data.from !== data.to, {
      message: 'From and to must be different users',
      path: ['to'],
    }),
});

export const listSettlementsSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

export const deleteSettlementSchema = z.object({
  params: z.object({
    settlementId: objectIdSchema,
  }),
});
