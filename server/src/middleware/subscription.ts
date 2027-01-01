import type { NextFunction, Request, Response } from 'express';
import { Errors } from '../lib/errors.js';
import { isSubscriptionActive } from '../lib/license.js';

export function requireActiveSubscription(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw Errors.unauthorized();
  }

  const active = isSubscriptionActive(
    req.user.role,
    req.user.trialEndsAt,
    req.user.paidUntil
  );

  if (!active) {
    throw Errors.forbidden(
      'SUBSCRIPTION_EXPIRED',
      'Your subscription has expired. Renew your plan to write or upload data.'
    );
  }

  next();
}
