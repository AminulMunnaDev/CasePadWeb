import { z } from 'zod';
import { PaymentStatus } from '@prisma/client';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid id'),
});

export const adminPaymentsQuerySchema = z.object({
  status: z.nativeEnum(PaymentStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const approvePaymentSchema = z
  .object({
    reviewNote: z.string().trim().max(500).optional(),
  })
  .optional()
  .default({});

export const rejectPaymentSchema = z.object({
  reason: z.string().trim().min(1, 'Rejection reason is required').max(500),
});

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const createPlanSchema = z.object({
  months: z.number().int().min(1).max(120),
  price: z.number().int().min(1),
  isActive: z.boolean().optional().default(true),
});

export const updatePlanSchema = z
  .object({
    months: z.number().int().min(1).max(120).optional(),
    price: z.number().int().min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const updateSettingsSchema = z.object({
  bkashNumber: z
    .string()
    .trim()
    .min(6, 'bKash number is too short')
    .max(20, 'bKash number is too long')
    .regex(/^[0-9+\-\s]+$/, 'bKash number contains invalid characters'),
});

export const createReleaseSchema = z.object({
  versionCode: z.number().int().positive(),
  versionName: z.string().trim().min(1).max(50),
  minSupportedCode: z.number().int().positive(),
  apkUrl: z.string().trim().url('apkUrl must be a valid URL'),
  sha256: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, 'sha256 must be a 64-character hex digest')
    .transform((v) => v.toLowerCase()),
  notes: z.string().max(5000).optional(),
});
