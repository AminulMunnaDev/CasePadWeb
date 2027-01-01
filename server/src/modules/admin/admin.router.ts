import { Router } from 'express';
import argon2 from 'argon2';
import { PaymentStatus, Role } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { Errors } from '../../lib/errors.js';
import { getActiveUntil, isSubscriptionActive } from '../../lib/license.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/admin.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../middleware/validate.js';
import {
  adminPaymentsQuerySchema,
  adminUsersQuerySchema,
  approvePaymentSchema,
  createPlanSchema,
  createReleaseSchema,
  rejectPaymentSchema,
  resetPasswordSchema,
  updatePlanSchema,
  updateSettingsSchema,
  uuidParamSchema,
} from './admin.schema.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

function addCalendarMonths(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return result;
}

adminRouter.get('/stats', async (_req, res) => {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [
    totalUsers,
    blockedUsers,
    activeUsers,
    pendingPayments,
    monthlyRevenueAgg,
  ] = await Promise.all([
    prisma.user.count({ where: { role: Role.LAWYER } }),
    prisma.user.count({ where: { role: Role.LAWYER, isBlocked: true } }),
    prisma.user.count({
      where: {
        role: Role.LAWYER,
        isBlocked: false,
        OR: [{ trialEndsAt: { gt: now } }, { paidUntil: { gt: now } }],
      },
    }),
    prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
    prisma.payment.aggregate({
      where: {
        status: PaymentStatus.APPROVED,
        reviewedAt: { gte: monthStart },
      },
      _sum: { amount: true },
    }),
  ]);

  const expiredUsers = Math.max(0, totalUsers - blockedUsers - activeUsers);

  res.json({
    totalUsers,
    activeUsers,
    expiredUsers,
    blockedUsers,
    pendingPayments,
    monthlyRevenue: monthlyRevenueAgg._sum.amount ?? 0,
  });
});

adminRouter.get(
  '/payments',
  validateQuery(adminPaymentsQuerySchema),
  async (_req, res) => {
    const { status, page, limit } = res.locals.query as z.infer<
      typeof adminPaymentsQuerySchema
    >;

    const where = status ? { status } : {};
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: {
            select: { id: true, name: true, phone: true },
          },
          plan: true,
        },
      }),
      prisma.payment.count({ where }),
    ]);

    res.json({
      payments: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  }
);

adminRouter.post(
  '/payments/:id/approve',
  validateParams(uuidParamSchema),
  validateBody(approvePaymentSchema),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;
    const { reviewNote } = req.body as z.infer<typeof approvePaymentSchema>;

    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();

      // Atomic transition: only PENDING -> APPROVED can succeed once
      const updated = await tx.payment.updateMany({
        where: {
          id,
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.APPROVED,
          reviewedAt: now,
          reviewNote: reviewNote ?? null,
        },
      });

      if (updated.count === 0) {
        const existing = await tx.payment.findUnique({
          where: { id },
          select: { id: true, status: true },
        });
        if (!existing) {
          throw Errors.notFound('PAYMENT_NOT_FOUND', 'Payment not found');
        }
        throw Errors.conflict(
          'PAYMENT_ALREADY_REVIEWED',
          `Payment is already ${existing.status}`
        );
      }

      const payment = await tx.payment.findUniqueOrThrow({
        where: { id },
        include: { user: true, plan: true },
      });

      const currentExpiry = getActiveUntil(
        payment.user.trialEndsAt,
        payment.user.paidUntil
      );
      const baseDate = currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
      const newPaidUntil = addCalendarMonths(baseDate, payment.months);

      const updatedUser = await tx.user.update({
        where: { id: payment.userId },
        data: { paidUntil: newPaidUntil },
        select: {
          id: true,
          name: true,
          phone: true,
          trialEndsAt: true,
          paidUntil: true,
        },
      });

      return { payment, user: updatedUser };
    });

    res.json({
      payment: {
        id: result.payment.id,
        userId: result.payment.userId,
        planId: result.payment.planId,
        months: result.payment.months,
        amount: result.payment.amount,
        senderPhone: result.payment.senderPhone,
        trxId: result.payment.trxId,
        status: result.payment.status,
        reviewNote: result.payment.reviewNote,
        reviewedAt: result.payment.reviewedAt,
        createdAt: result.payment.createdAt,
      },
      user: result.user,
    });
  }
);

adminRouter.post(
  '/payments/:id/reject',
  validateParams(uuidParamSchema),
  validateBody(rejectPaymentSchema),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;
    const { reason } = req.body as z.infer<typeof rejectPaymentSchema>;

    const payment = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.payment.updateMany({
        where: {
          id,
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.REJECTED,
          reviewNote: reason,
          reviewedAt: now,
        },
      });

      if (updated.count === 0) {
        const existing = await tx.payment.findUnique({
          where: { id },
          select: { id: true, status: true },
        });
        if (!existing) {
          throw Errors.notFound('PAYMENT_NOT_FOUND', 'Payment not found');
        }
        throw Errors.conflict(
          'PAYMENT_ALREADY_REVIEWED',
          `Payment is already ${existing.status}`
        );
      }

      return tx.payment.findUniqueOrThrow({ where: { id } });
    });

    res.json({ payment });
  }
);

adminRouter.get(
  '/users',
  validateQuery(adminUsersQuerySchema),
  async (_req, res) => {
    const { q, page, limit } = res.locals.query as z.infer<
      typeof adminUsersQuerySchema
    >;

    const where = {
      role: Role.LAWYER,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { phone: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const skip = (page - 1) * limit;

    // Privacy rule: Admin NEVER sees clients, cases, hearings, fees, or documents
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isBlocked: true,
          trialEndsAt: true,
          paidUntil: true,
          storageUsed: true,
          createdAt: true,
          _count: {
            select: { devices: true, payments: true },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const enriched = users.map((u) => ({
      id: u.id,
      name: u.name,
      phone: u.phone,
      role: u.role,
      isBlocked: u.isBlocked,
      trialEndsAt: u.trialEndsAt.toISOString(),
      paidUntil: u.paidUntil ? u.paidUntil.toISOString() : null,
      activeUntil: getActiveUntil(u.trialEndsAt, u.paidUntil).toISOString(),
      isActive: isSubscriptionActive(u.role, u.trialEndsAt, u.paidUntil),
      storageUsed: u.storageUsed,
      deviceCount: u._count.devices,
      paymentCount: u._count.payments,
      createdAt: u.createdAt.toISOString(),
    }));

    res.json({
      users: enriched,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  }
);

adminRouter.get(
  '/users/:id',
  validateParams(uuidParamSchema),
  async (_req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;

    // Privacy rule: Only profile, devices, and payment history — NO legal case data
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isBlocked: true,
        trialEndsAt: true,
        paidUntil: true,
        storageUsed: true,
        createdAt: true,
        devices: {
          select: {
            id: true,
            installId: true,
            lastSeenAt: true,
          },
          orderBy: { lastSeenAt: 'desc' },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { plan: true },
        },
      },
    });

    if (!user) {
      throw Errors.notFound('USER_NOT_FOUND', 'User not found');
    }

    res.json({
      user: {
        ...user,
        activeUntil: getActiveUntil(user.trialEndsAt, user.paidUntil).toISOString(),
        isActive: isSubscriptionActive(user.role, user.trialEndsAt, user.paidUntil),
      },
    });
  }
);

adminRouter.post(
  '/users/:id/block',
  validateParams(uuidParamSchema),
  async (_req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'User not found');
    }
    if (target.role === Role.ADMIN) {
      throw Errors.forbidden('CANNOT_BLOCK_ADMIN', 'Administrator accounts cannot be blocked');
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { isBlocked: true },
      }),
      prisma.device.updateMany({
        where: { userId: id },
        data: { refreshHash: null },
      }),
    ]);

    res.json({ ok: true, isBlocked: true });
  }
);

adminRouter.post(
  '/users/:id/unblock',
  validateParams(uuidParamSchema),
  async (_req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'User not found');
    }

    await prisma.user.update({
      where: { id },
      data: { isBlocked: false },
    });

    res.json({ ok: true, isBlocked: false });
  }
);

adminRouter.post(
  '/users/:id/reset-password',
  validateParams(uuidParamSchema),
  validateBody(resetPasswordSchema),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;
    const { newPassword } = req.body as z.infer<typeof resetPasswordSchema>;

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'User not found');
    }

    const passwordHash = await argon2.hash(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { passwordHash },
      }),
      prisma.device.updateMany({
        where: { userId: id },
        data: { refreshHash: null },
      }),
    ]);

    res.json({ ok: true });
  }
);

adminRouter.post(
  '/users/:id/reset-devices',
  validateParams(uuidParamSchema),
  async (_req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!target) {
      throw Errors.notFound('USER_NOT_FOUND', 'User not found');
    }

    const deleted = await prisma.device.deleteMany({
      where: { userId: id },
    });

    res.json({ ok: true, removedDevices: deleted.count });
  }
);

adminRouter.get('/plans', async (_req, res) => {
  const plans = await prisma.plan.findMany({
    orderBy: [{ months: 'asc' }, { price: 'asc' }],
  });
  res.json({ plans });
});

adminRouter.post(
  '/plans',
  validateBody(createPlanSchema),
  async (req, res) => {
    const data = req.body as z.infer<typeof createPlanSchema>;
    const plan = await prisma.plan.create({ data });
    res.status(201).json({ plan });
  }
);

adminRouter.patch(
  '/plans/:id',
  validateParams(uuidParamSchema),
  validateBody(updatePlanSchema),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof uuidParamSchema>;
    const data = req.body as z.infer<typeof updatePlanSchema>;

    const plan = await prisma.plan.update({
      where: { id },
      data,
    });

    res.json({ plan });
  }
);

adminRouter.get('/settings', async (_req, res) => {
  const setting = await prisma.appSetting.findUnique({
    where: { key: 'bkashNumber' },
  });
  res.json({ bkashNumber: setting?.value ?? '' });
});

adminRouter.put(
  '/settings',
  validateBody(updateSettingsSchema),
  async (req, res) => {
    const { bkashNumber } = req.body as z.infer<typeof updateSettingsSchema>;

    const setting = await prisma.appSetting.upsert({
      where: { key: 'bkashNumber' },
      update: { value: bkashNumber },
      create: { key: 'bkashNumber', value: bkashNumber },
    });

    res.json({ bkashNumber: setting.value });
  }
);

adminRouter.get('/releases', async (_req, res) => {
  const releases = await prisma.appRelease.findMany({
    orderBy: { versionCode: 'desc' },
    take: 25,
  });
  res.json({ releases });
});

adminRouter.post(
  '/releases',
  validateBody(createReleaseSchema),
  async (req, res) => {
    const data = req.body as z.infer<typeof createReleaseSchema>;

    const release = await prisma.appRelease.create({
      data,
    });

    res.status(201).json({ release });
  }
);
