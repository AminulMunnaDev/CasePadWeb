import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../lib/jwt.js';
import { Errors } from '../lib/errors.js';

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw Errors.unauthorized('MISSING_TOKEN', 'Authorization header is required');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw Errors.unauthorized('MISSING_TOKEN', 'Bearer token is required');
  }

  let payload;
  try {
    payload = await verifyAccessToken(token);
  } catch {
    throw Errors.unauthorized('INVALID_TOKEN', 'Access token is invalid or expired');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      isBlocked: true,
      trialEndsAt: true,
      paidUntil: true,
      storageUsed: true,
    },
  });

  if (!user) {
    throw Errors.unauthorized('USER_NOT_FOUND', 'User account does not exist');
  }

  if (user.isBlocked) {
    throw Errors.forbidden('ACCOUNT_BLOCKED', 'Your account has been blocked by administrator');
  }

  // If the token is bound to a device, verify the device still has an active session
  if (payload.deviceId) {
    const device = await prisma.device.findFirst({
      where: {
        id: payload.deviceId,
        userId: user.id,
        refreshHash: { not: null },
      },
      select: { id: true },
    });
    if (!device) {
      throw Errors.unauthorized('SESSION_REVOKED', 'Device session has been revoked');
    }
  }

  req.user = {
    ...user,
    deviceId: payload.deviceId,
  };

  next();
}
