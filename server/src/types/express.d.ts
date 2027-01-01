import type { Role } from '@prisma/client';

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: Role;
  isBlocked: boolean;
  trialEndsAt: Date;
  paidUntil: Date | null;
  storageUsed: number;
  deviceId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
