import { Router } from 'express';
import argon2 from 'argon2';
import { Role } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { Errors } from '../../lib/errors.js';
import {
  generateRefreshToken,
  hashRefreshToken,
  parseRefreshToken,
  signAccessToken,
  verifyRefreshTokenHash,
} from '../../lib/jwt.js';
import {
  getActiveUntil,
  isSubscriptionActive,
  signLicenseToken,
} from '../../lib/license.js';
import { APP_CONSTANTS } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validateBody } from '../../middleware/validate.js';
import {
  loginSchema,
  refreshSchema,
  registerSchema,
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
} from './auth.schema.js';

export const authRouter = Router();

function formatUserResponse(user: {
  id: string;
  name: string;
  phone: string;
  role: Role;
  trialEndsAt: Date;
  paidUntil: Date | null;
  storageUsed: number;
}) {
  const activeUntil = getActiveUntil(user.trialEndsAt, user.paidUntil);
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    trialEndsAt: user.trialEndsAt.toISOString(),
    paidUntil: user.paidUntil ? user.paidUntil.toISOString() : null,
    activeUntil: activeUntil.toISOString(),
    isActive: isSubscriptionActive(user.role, user.trialEndsAt, user.paidUntil),
    storageUsed: user.storageUsed,
    storageLimit: APP_CONSTANTS.MAX_STORAGE_BYTES,
  };
}

authRouter.post(
  '/register',
  authRateLimiter,
  validateBody(registerSchema),
  async (req, res) => {
    const { name, phone, password, installId } = req.body as RegisterInput;

    const existing = await prisma.user.findUnique({
      where: { phone },
      select: { id: true },
    });
    if (existing) {
      throw Errors.conflict('PHONE_ALREADY_REGISTERED', 'This phone number is already registered');
    }

    const passwordHash = await argon2.hash(password);
    const trialEndsAt = new Date(
      Date.now() + APP_CONSTANTS.TRIAL_DAYS * 24 * 60 * 60 * 1000
    );

    const { user, device, refreshToken } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name,
          phone,
          passwordHash,
          role: Role.LAWYER,
          trialEndsAt,
        },
      });

      const createdDevice = await tx.device.create({
        data: {
          userId: createdUser.id,
          installId,
        },
      });

      const token = generateRefreshToken(createdDevice.id);
      const updatedDevice = await tx.device.update({
        where: { id: createdDevice.id },
        data: {
          refreshHash: hashRefreshToken(token),
          lastSeenAt: new Date(),
        },
      });

      return { user: createdUser, device: updatedDevice, refreshToken: token };
    });

    const [accessToken, licenseToken] = await Promise.all([
      signAccessToken({ sub: user.id, role: user.role, deviceId: device.id }),
      signLicenseToken({
        userId: user.id,
        role: user.role,
        trialEndsAt: user.trialEndsAt,
        paidUntil: user.paidUntil,
      }),
    ]);

    res.status(201).json({
      accessToken,
      refreshToken,
      licenseToken,
      user: formatUserResponse(user),
    });
  }
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateBody(loginSchema),
  async (req, res) => {
    const { phone, password, installId } = req.body as LoginInput;

    const user = await prisma.user.findUnique({
      where: { phone },
    });
    if (!user) {
      throw Errors.unauthorized('INVALID_CREDENTIALS', 'Invalid phone number or password');
    }

    if (user.isBlocked) {
      throw Errors.forbidden('ACCOUNT_BLOCKED', 'Your account has been blocked by administrator');
    }

    const validPassword = await argon2.verify(user.passwordHash, password);
    if (!validPassword) {
      throw Errors.unauthorized('INVALID_CREDENTIALS', 'Invalid phone number or password');
    }

    const { device, refreshToken } = await prisma.$transaction(async (tx) => {
      let existingDevice = await tx.device.findUnique({
        where: {
          userId_installId: {
            userId: user.id,
            installId,
          },
        },
      });

      if (!existingDevice) {
        if (user.role === Role.LAWYER) {
          const deviceCount = await tx.device.count({
            where: { userId: user.id },
          });
          if (deviceCount >= APP_CONSTANTS.MAX_DEVICES_PER_USER) {
            throw Errors.forbidden(
              'DEVICE_LIMIT_REACHED',
              `Maximum ${APP_CONSTANTS.MAX_DEVICES_PER_USER} devices allowed per account. Contact admin to reset devices.`
            );
          }
        }

        existingDevice = await tx.device.create({
          data: {
            userId: user.id,
            installId,
          },
        });
      }

      const token = generateRefreshToken(existingDevice.id);
      const updated = await tx.device.update({
        where: { id: existingDevice.id },
        data: {
          refreshHash: hashRefreshToken(token),
          lastSeenAt: new Date(),
        },
      });

      return { device: updated, refreshToken: token };
    });

    const [accessToken, licenseToken] = await Promise.all([
      signAccessToken({ sub: user.id, role: user.role, deviceId: device.id }),
      signLicenseToken({
        userId: user.id,
        role: user.role,
        trialEndsAt: user.trialEndsAt,
        paidUntil: user.paidUntil,
      }),
    ]);

    res.json({
      accessToken,
      refreshToken,
      licenseToken,
      user: formatUserResponse(user),
    });
  }
);

authRouter.post(
  '/refresh',
  authRateLimiter,
  validateBody(refreshSchema),
  async (req, res) => {
    const { refreshToken } = req.body as RefreshInput;

    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) {
      throw Errors.unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
    }

    const device = await prisma.device.findUnique({
      where: { id: parsed.deviceId },
      include: { user: true },
    });

    if (!device || !device.refreshHash) {
      throw Errors.unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or revoked');
    }

    if (device.user.isBlocked) {
      throw Errors.forbidden('ACCOUNT_BLOCKED', 'Your account has been blocked by administrator');
    }

    const isMatch = verifyRefreshTokenHash(refreshToken, device.refreshHash);
    if (!isMatch) {
      // Possible token replay: revoke this device's refresh session immediately
      await prisma.device.update({
        where: { id: device.id },
        data: { refreshHash: null },
      });
      throw Errors.unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or revoked');
    }

    // Rotate refresh token on every refresh
    const nextRefreshToken = generateRefreshToken(device.id);
    await prisma.device.update({
      where: { id: device.id },
      data: {
        refreshHash: hashRefreshToken(nextRefreshToken),
        lastSeenAt: new Date(),
      },
    });

    const [accessToken, licenseToken] = await Promise.all([
      signAccessToken({
        sub: device.user.id,
        role: device.user.role,
        deviceId: device.id,
      }),
      signLicenseToken({
        userId: device.user.id,
        role: device.user.role,
        trialEndsAt: device.user.trialEndsAt,
        paidUntil: device.user.paidUntil,
      }),
    ]);

    res.json({
      accessToken,
      refreshToken: nextRefreshToken,
      licenseToken,
    });
  }
);

authRouter.post('/logout', requireAuth, async (req, res) => {
  if (req.user?.deviceId) {
    await prisma.device.updateMany({
      where: {
        id: req.user.deviceId,
        userId: req.user.id,
      },
      data: { refreshHash: null },
    });
  }

  res.json({ ok: true });
});
