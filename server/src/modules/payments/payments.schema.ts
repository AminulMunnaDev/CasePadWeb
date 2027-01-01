import { z } from 'zod';

export const createPaymentSchema = z.object({
  planId: z.string().uuid('Invalid planId'),
  trxId: z
    .string()
    .trim()
    .min(4, 'Transaction ID is too short')
    .max(64, 'Transaction ID is too long')
    .transform((v) => v.toUpperCase()),
  senderPhone: z
    .string()
    .trim()
    .min(6, 'Sender phone is too short')
    .max(20, 'Sender phone is too long')
    .regex(/^[0-9+\-\s]+$/, 'Sender phone contains invalid characters'),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
