import { Router } from 'express';
import { APP_CONSTANTS } from '../../config/env.js';
import {
  getActiveUntil,
  isSubscriptionActive,
  signLicenseToken,
} from '../../lib/license.js';
import { requireAuth } from '../../middleware/auth.js';

export const meRouter = Router();

meRouter.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const activeUntil = getActiveUntil(user.trialEndsAt, user.paidUntil);
  const isActive = isSubscriptionActive(user.role, user.trialEndsAt, user.paidUntil);

  const licenseToken = await signLicenseToken({
    userId: user.id,
    role: user.role,
    trialEndsAt: user.trialEndsAt,
    paidUntil: user.paidUntil,
  });

  res.json({
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      trialEndsAt: user.trialEndsAt.toISOString(),
      paidUntil: user.paidUntil ? user.paidUntil.toISOString() : null,
      activeUntil: activeUntil.toISOString(),
      isActive,
      storageUsed: user.storageUsed,
      storageLimit: APP_CONSTANTS.MAX_STORAGE_BYTES,
    },
    licenseToken,
  });
});
