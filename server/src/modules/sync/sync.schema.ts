import { z } from 'zod';
import { CaseStatus, CourtType, FeeType } from '@prisma/client';
import { APP_CONSTANTS } from '../../config/env.js';

export const syncEntitySchema = z.enum([
  'client',
  'case',
  'hearing',
  'fee',
  'document',
]);

export type SyncEntity = z.infer<typeof syncEntitySchema>;

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const clientDataSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  note: z.string().max(5000).nullable().optional(),
});

export const caseDataSchema = z.object({
  clientId: z.string().uuid(),
  caseNumber: z.string().trim().min(1).max(100),
  caseYear: z.number().int().min(1900).max(2200).nullable().optional(),
  caseType: z.string().trim().min(1).max(100),
  courtType: z.nativeEnum(CourtType),
  courtName: z.string().trim().min(1).max(200),
  section: z.string().trim().max(200).nullable().optional(),
  thana: z.string().trim().max(150).nullable().optional(),
  clientSide: z.string().trim().max(200).nullable().optional(),
  opponent: z.string().trim().max(200).nullable().optional(),
  status: z.nativeEnum(CaseStatus).optional().default(CaseStatus.ACTIVE),
  note: z.string().max(10000).nullable().optional(),
});

export const hearingDataSchema = z.object({
  caseId: z.string().uuid(),
  date: dateOnlySchema,
  purpose: z.string().trim().min(1).max(500),
  outcome: z.string().max(5000).nullable().optional(),
});

export const feeDataSchema = z.object({
  caseId: z.string().uuid(),
  type: z.nativeEnum(FeeType),
  amount: z.number().int().min(0),
  date: dateOnlySchema,
  note: z.string().max(2000).nullable().optional(),
});

export const documentDataSchema = z.object({
  caseId: z.string().uuid(),
  title: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(100),
  sizeBytes: z.number().int().positive().max(APP_CONSTANTS.MAX_DOCUMENT_SIZE_BYTES),
});

export const syncChangeSchema = z.object({
  entity: syncEntitySchema,
  id: z.string().uuid(),
  mutationId: z.string().uuid(),
  baseVersion: z.number().int().min(0),
  deleted: z.boolean().default(false),
  data: z.record(z.string(), z.unknown()).optional().default({}),
});

export const syncPushSchema = z.object({
  changes: z
    .array(syncChangeSchema)
    .max(APP_CONSTANTS.MAX_SYNC_PUSH_BATCH, `Maximum ${APP_CONSTANTS.MAX_SYNC_PUSH_BATCH} changes per push`),
});

export const syncPullQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(APP_CONSTANTS.MAX_SYNC_PULL_LIMIT)
    .default(APP_CONSTANTS.DEFAULT_SYNC_PULL_LIMIT),
});

export type SyncChange = z.infer<typeof syncChangeSchema>;
export type SyncPushInput = z.infer<typeof syncPushSchema>;
export type SyncPullQuery = z.infer<typeof syncPullQuerySchema>;
