import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const DEFAULT_PLANS = [
  { months: 1, price: 50 },
  { months: 6, price: 300 },
  { months: 12, price: 600 },
];

async function main() {
  // Seed default plans (idempotent by months)
  for (const plan of DEFAULT_PLANS) {
    const existing = await prisma.plan.findFirst({
      where: { months: plan.months },
    });
    if (!existing) {
      await prisma.plan.create({
        data: {
          months: plan.months,
          price: plan.price,
          isActive: true,
        },
      });
    }
  }

  // Seed default bKash number setting
  const defaultBkash = process.env.DEFAULT_BKASH_NUMBER || '01700000000';
  await prisma.appSetting.upsert({
    where: { key: 'bkashNumber' },
    update: {},
    create: {
      key: 'bkashNumber',
      value: defaultBkash,
    },
  });

  // Seed default admin account
  const adminPhone = (process.env.ADMIN_PHONE || '01700000000').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
  const adminName = process.env.ADMIN_NAME || 'System Admin';

  const existingAdmin = await prisma.user.findUnique({
    where: { phone: adminPhone },
  });

  if (!existingAdmin) {
    const passwordHash = await argon2.hash(adminPassword);
    const farFuture = new Date();
    farFuture.setFullYear(farFuture.getFullYear() + 100);

    await prisma.user.create({
      data: {
        name: adminName,
        phone: adminPhone,
        passwordHash,
        role: Role.ADMIN,
        trialEndsAt: farFuture,
        paidUntil: farFuture,
      },
    });
    console.log(`Seeded admin user: ${adminPhone}`);
  } else {
    console.log(`Admin user already exists: ${adminPhone}`);
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
