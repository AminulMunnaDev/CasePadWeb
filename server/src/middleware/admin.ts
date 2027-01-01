import type { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { Errors } from '../lib/errors.js';

export function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    throw Errors.unauthorized();
  }
  if (req.user.role !== Role.ADMIN) {
    throw Errors.forbidden('ADMIN_ONLY', 'Administrator access is required');
  }
  next();
}
