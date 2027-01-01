import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { Errors } from '../../lib/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import { paymentRateLimiter } from '../../middleware/rateLimit.js';
import { validateBody } from '../../middleware/validate.js';
import { createPaymentSchema, type CreatePaymentInput } from './payments.schema.js';

export const plansRouter = Router();
export const paymentsRouter = Router();

plansRouter.get('/', requireAuth, async (_req, res) => {
  const [plans, bkashSetting] = await Promise.all([
    prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { months: 'asc' },
    }),
    prisma.appSetting.findUnique({
      where: { key: 'bkashNumber' },
    }),
  ]);

  res.json({
    bkashNumber: bkashSetting?.value ?? '',
    plans,
  });
});

paymentsRouter.post(
  '/',
  requireAuth,
  paymentRateLimiter,
  validateBody(createPaymentSchema),
  async (req, res) => {
    const userId = req.user!.id;
    const { planId, trxId, senderPhone } = req.body as CreatePaymentInput;

    const plan = await prisma.plan.findFirst({
      where: { id: planId, isActive: true },
    });
    if (!plan) {
      throw Errors.notFound('PLAN_NOT_FOUND', 'Selected subscription plan is not available');
    }

    const existingTrx = await prisma.payment.findUnique({
      where: { trxId },
      select: { id: true },
    });
    if (existingTrx) {
      throw Errors.conflict('DUPLICATE_TRX_ID', 'This transaction ID has already been submitted');
    }

    const payment = await prisma.payment.create({
      data: {
        userId,
        planId: plan.id,
        months: plan.months,
        amount: plan.price,
        senderPhone,
        trxId,
      },
      include: {
        plan: true,
      },
    });

    res.status(201).json({ payment });
  }
);

paymentsRouter.get('/', requireAuth, async (req, res) => {
  const userId = req.user!.id;

  const payments = await prisma.payment.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      plan: true,
    },
  });

  res.json({ payments });
});
