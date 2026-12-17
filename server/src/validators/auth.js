import { z } from 'zod';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email must be at most 254 characters')
  .email('Invalid email address');

const withinBcryptByteLimit = (value) => Buffer.byteLength(value, 'utf8') <= 72;

export const registerBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(50, 'Name must be at most 50 characters'),
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine(withinBcryptByteLimit, {
      message: 'Password must be at most 72 bytes',
    }),
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Password is required')
    .refine(withinBcryptByteLimit, {
      message: 'Password must be at most 72 bytes',
    }),
});

export const registerSchema = z.object({ body: registerBodySchema });

export const loginSchema = z.object({ body: loginBodySchema });
