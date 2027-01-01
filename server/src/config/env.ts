import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  LICENSE_PRIVATE_KEY: z.string().min(1, 'LICENSE_PRIVATE_KEY is required'),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY: z.string().optional().default(''),
  R2_SECRET_KEY: z.string().optional().default(''),
  R2_BUCKET: z.string().optional().default(''),
  ADMIN_ORIGIN: z.string().optional().default('http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  LICENSE_PRIVATE_KEY: parsed.data.LICENSE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  ADMIN_ORIGINS: parsed.data.ADMIN_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};

export const APP_CONSTANTS = {
  TRIAL_DAYS: 30,
  MAX_DEVICES_PER_USER: 2,
  MAX_STORAGE_BYTES: 500 * 1024 * 1024, // 500 MB
  MAX_DOCUMENT_SIZE_BYTES: 20 * 1024 * 1024, // 20 MB per file
  MAX_SYNC_PUSH_BATCH: 100,
  DEFAULT_SYNC_PULL_LIMIT: 500,
  MAX_SYNC_PULL_LIMIT: 500,
  ACCESS_TOKEN_TTL_SECONDS: 15 * 60, // 15 minutes
  LICENSE_MAX_OFFLINE_DAYS: 7,
  ALLOWED_DOCUMENT_MIME_TYPES: new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ]),
} as const;
