import { z } from 'zod';

const phoneSchema = z
  .string()
  .trim()
  .min(6, 'Phone number is too short')
  .max(20, 'Phone number is too long')
  .regex(/^[0-9+\-\s]+$/, 'Phone number contains invalid characters');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  phone: phoneSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  installId: z.string().trim().min(4, 'installId is required').max(128),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'Password is required').max(128),
  installId: z.string().trim().min(4, 'installId is required').max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'refreshToken is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
