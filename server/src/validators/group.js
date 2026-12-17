import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id')
  .transform((value) => value.toLowerCase());

export const createGroupSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Group name is required')
      .max(60, 'Group name must be at most 60 characters'),
  }),
});

export const groupParamsSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
});

export const addMemberSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
  }),
  body: z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, 'Email must be at most 254 characters')
      .email('Invalid email address'),
  }),
});

export const removeMemberSchema = z.object({
  params: z.object({
    groupId: objectIdSchema,
    userId: objectIdSchema,
  }),
});
