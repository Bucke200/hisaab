import 'dotenv/config';
import { z } from 'zod';

const TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/hisaab_test';
const TEST_JWT_SECRET = 'test-jwt-secret-with-at-least-32-characters!!';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z
    .string()
    .refine((value) => Buffer.byteLength(value, 'utf8') >= 32, {
      message: 'JWT_SECRET must be at least 32 bytes long',
    }),
  JWT_EXPIRES_IN: z
    .string()
    .trim()
    .regex(/^\d+(ms|s|m|h|d)$/, 'JWT_EXPIRES_IN must be a duration like 7d')
    .default('7d'),
  RATE_LIMIT_IP_SOURCE: z.string().trim().min(1).default('ip'),
  RATE_LIMIT_IP_HOPS: z.coerce.number().int().min(1).default(1),
});

export function parseEnv(raw = process.env) {
  const input = { ...raw };
  if (input.NODE_ENV === 'test') {
    if (!input.MONGODB_URI) input.MONGODB_URI = TEST_MONGODB_URI;
    if (!input.JWT_SECRET) input.JWT_SECRET = TEST_JWT_SECRET;
  }

  const result = envSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
export default env;
