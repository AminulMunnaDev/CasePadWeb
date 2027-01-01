import crypto from 'node:crypto';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { importSPKI, jwtVerify } from 'jose';
import argon2 from 'argon2';
import { Role } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { getLicensePublicKeyPem } from '../src/lib/license.js';

const app = createApp();

const TEST_PREFIX = '01999';
const ADMIN_PHONE = `${TEST_PREFIX}000001`;
const LAWYER_A_PHONE = `${TEST_PREFIX}000002`;
const LAWYER_B_PHONE = `${TEST_PREFIX}000003`;
const PASSWORD = 'Password123!';

async function cleanupTestData() {
  const testUsers = await prisma.user.findMany({
    where: { phone: { startsWith: TEST_PREFIX } },
    select: { id: true },
  });
  const userIds = testUsers.map((u) => u.id);

  if (userIds.length > 0) {
    await prisma.document.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.feeEntry.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.hearing.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.case.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.client.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.payment.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.device.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }

  await prisma.appRelease.deleteMany({ where: { versionCode: 9999 } });
}

describe('CasePad Backend API', () => {
  let adminToken = '';
  let lawyerAToken = '';
  let lawyerARefresh = '';
  let lawyerAId = '';
  let lawyerBToken = '';
  let planId = '';

  beforeAll(async () => {
    await cleanupTestData();

    // Ensure at least one active plan exists
    let plan = await prisma.plan.findFirst({ where: { isActive: true } });
    if (!plan) {
      plan = await prisma.plan.create({
        data: { months: 1, price: 50, isActive: true },
      });
    }
    planId = plan.id;

    await prisma.appSetting.upsert({
      where: { key: 'bkashNumber' },
      update: {},
      create: { key: 'bkashNumber', value: '01700000000' },
    });

    // Create test admin user
    const adminHash = await argon2.hash(PASSWORD);
    const farFuture = new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000);
    await prisma.user.create({
      data: {
        name: 'Test Admin',
        phone: ADMIN_PHONE,
        passwordHash: adminHash,
        role: Role.ADMIN,
        trialEndsAt: farFuture,
        paidUntil: farFuture,
      },
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        phone: ADMIN_PHONE,
        password: PASSWORD,
        installId: 'admin-web-1',
      });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.accessToken;
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  describe('Auth, Devices & Ed25519 License', () => {
    it('registers Lawyer A with 30-day trial and valid Ed25519 licenseToken', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Advocate Rahim',
        phone: LAWYER_A_PHONE,
        password: PASSWORD,
        installId: 'device-a-1',
      });

      expect(res.status).toBe(201);
      expect(res.body.accessToken).toBeTruthy();
      expect(res.body.refreshToken).toBeTruthy();
      expect(res.body.licenseToken).toBeTruthy();
      expect(res.body.user.isActive).toBe(true);

      lawyerAToken = res.body.accessToken;
      lawyerARefresh = res.body.refreshToken;
      lawyerAId = res.body.user.id;

      // Verify Ed25519 license signature
      const publicKey = await importSPKI(getLicensePublicKeyPem(), 'EdDSA');
      const verified = await jwtVerify(res.body.licenseToken, publicKey, {
        algorithms: ['EdDSA'],
      });
      expect(verified.payload.sub).toBe(lawyerAId);
    });

    it('enforces max 2 devices per lawyer account', async () => {
      const second = await request(app).post('/api/v1/auth/login').send({
        phone: LAWYER_A_PHONE,
        password: PASSWORD,
        installId: 'device-a-2',
      });
      expect(second.status).toBe(200);

      const third = await request(app).post('/api/v1/auth/login').send({
        phone: LAWYER_A_PHONE,
        password: PASSWORD,
        installId: 'device-a-3',
      });
      expect(third.status).toBe(403);
      expect(third.body.error.code).toBe('DEVICE_LIMIT_REACHED');
    });

    it('rotates refresh token and rejects reuse of old refresh token', async () => {
      const oldRefresh = lawyerARefresh;
      const refreshed = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: oldRefresh });

      expect(refreshed.status).toBe(200);
      expect(refreshed.body.refreshToken).not.toBe(oldRefresh);
      lawyerAToken = refreshed.body.accessToken;
      lawyerARefresh = refreshed.body.refreshToken;

      // Reusing old refresh token fails and revokes that device session
      const reuse = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: oldRefresh });
      expect(reuse.status).toBe(401);

      // Re-login on device-a-1 to restore active session for subsequent tests
      const relogin = await request(app).post('/api/v1/auth/login').send({
        phone: LAWYER_A_PHONE,
        password: PASSWORD,
        installId: 'device-a-1',
      });
      expect(relogin.status).toBe(200);
      lawyerAToken = relogin.body.accessToken;
      lawyerARefresh = relogin.body.refreshToken;
    });

    it('registers Lawyer B for isolation tests', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Advocate Karim',
        phone: LAWYER_B_PHONE,
        password: PASSWORD,
        installId: 'device-b-1',
      });
      expect(res.status).toBe(201);
      lawyerBToken = res.body.accessToken;
    });
  });

  describe('Sync Push & Pull (Isolation, Idempotency, Conflicts)', () => {
    const clientId = crypto.randomUUID();
    const caseId = crypto.randomUUID();
    const hearingId = crypto.randomUUID();
    const feeId = crypto.randomUUID();
    const clientMutation1 = crypto.randomUUID();
    let clientVersion = 0;

    it('applies out-of-order parent/child batch in correct dependency order', async () => {
      const res = await request(app)
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${lawyerAToken}`)
        .send({
          changes: [
            // Intentionally put child entities before parent entities
            {
              entity: 'hearing',
              id: hearingId,
              mutationId: crypto.randomUUID(),
              baseVersion: 0,
              deleted: false,
              data: {
                caseId,
                date: '2027-02-15',
                purpose: 'Charge framing',
              },
            },
            {
              entity: 'fee',
              id: feeId,
              mutationId: crypto.randomUUID(),
              baseVersion: 0,
              deleted: false,
              data: {
                caseId,
                type: 'AGREED',
                amount: 15000,
                date: '2027-01-10',
                note: 'Initial fee',
              },
            },
            {
              entity: 'case',
              id: caseId,
              mutationId: crypto.randomUUID(),
              baseVersion: 0,
              deleted: false,
              data: {
                clientId,
                caseNumber: 'CR-101/2027',
                caseYear: 2027,
                caseType: 'CR',
                courtType: 'MAGISTRATE',
                courtName: 'CMM Court Dhaka',
                status: 'ACTIVE',
              },
            },
            {
              entity: 'client',
              id: clientId,
              mutationId: clientMutation1,
              baseVersion: 0,
              deleted: false,
              data: {
                name: 'Md. Hasan',
                phone: '01811111111',
              },
            },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.applied).toHaveLength(4);
      expect(res.body.conflicts).toHaveLength(0);
      expect(res.body.rejected).toHaveLength(0);

      const appliedClient = res.body.applied.find(
        (a: { id: string }) => a.id === clientId
      );
      clientVersion = appliedClient.serverVersion;
      expect(clientVersion).toBe(1);
    });

    it('handles idempotent retries with the same mutationId', async () => {
      const retry = await request(app)
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${lawyerAToken}`)
        .send({
          changes: [
            {
              entity: 'client',
              id: clientId,
              mutationId: clientMutation1,
              baseVersion: 0,
              deleted: false,
              data: { name: 'Md. Hasan' },
            },
          ],
        });

      expect(retry.status).toBe(200);
      expect(retry.body.applied).toEqual([
        { id: clientId, serverVersion: clientVersion },
      ]);
      expect(retry.body.conflicts).toHaveLength(0);
    });

    it('returns conflict when baseVersion does not match serverVersion', async () => {
      const conflictRes = await request(app)
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${lawyerAToken}`)
        .send({
          changes: [
            {
              entity: 'client',
              id: clientId,
              mutationId: crypto.randomUUID(),
              baseVersion: 0, // stale, current is 1
              deleted: false,
              data: { name: 'Stale Name' },
            },
          ],
        });

      expect(conflictRes.status).toBe(200);
      expect(conflictRes.body.applied).toHaveLength(0);
      expect(conflictRes.body.conflicts).toHaveLength(1);
      expect(conflictRes.body.conflicts[0].id).toBe(clientId);
      expect(conflictRes.body.conflicts[0].server.data.name).toBe('Md. Hasan');
    });

    it('isolates data between Lawyer A and Lawyer B', async () => {
      // Lawyer B cannot pull Lawyer A's data
      const pullB = await request(app)
        .get('/api/v1/sync/pull?since=0&limit=500')
        .set('Authorization', `Bearer ${lawyerBToken}`);
      expect(pullB.status).toBe(200);
      expect(pullB.body.changes).toHaveLength(0);

      // Lawyer B cannot overwrite Lawyer A's client or attach a case to it
      const attackPush = await request(app)
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${lawyerBToken}`)
        .send({
          changes: [
            {
              entity: 'client',
              id: clientId,
              mutationId: crypto.randomUUID(),
              baseVersion: clientVersion,
              deleted: false,
              data: { name: 'Hijacked' },
            },
            {
              entity: 'case',
              id: crypto.randomUUID(),
              mutationId: crypto.randomUUID(),
              baseVersion: 0,
              deleted: false,
              data: {
                clientId, // belongs to Lawyer A!
                caseNumber: 'HIJACK-1',
                caseType: 'CR',
                courtType: 'CIVIL',
                courtName: 'District Judge',
              },
            },
          ],
        });

      expect(attackPush.status).toBe(200);
      expect(attackPush.body.applied).toHaveLength(0);
      expect(attackPush.body.rejected).toHaveLength(2);
    });

    it('pulls all records in serverVersion order for Lawyer A', async () => {
      const pullA = await request(app)
        .get('/api/v1/sync/pull?since=0&limit=500')
        .set('Authorization', `Bearer ${lawyerAToken}`);

      expect(pullA.status).toBe(200);
      expect(pullA.body.changes).toHaveLength(4);
      expect(pullA.body.hasMore).toBe(false);
      expect(pullA.body.nextCursor).toBe(4);
    });
  });

  describe('Payments, Subscription Enforcement & Admin', () => {
    let paymentId = '';

    it('submits payment with normalized TrxID and approves it exactly once', async () => {
      const plansRes = await request(app)
        .get('/api/v1/plans')
        .set('Authorization', `Bearer ${lawyerAToken}`);
      expect(plansRes.status).toBe(200);
      expect(plansRes.body.plans.length).toBeGreaterThan(0);

      const trxId = `  trx${Date.now()}ab  `;
      const payRes = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${lawyerAToken}`)
        .send({
          planId,
          trxId,
          senderPhone: '01712345678',
        });
      expect(payRes.status).toBe(201);
      expect(payRes.body.payment.trxId).toBe(trxId.trim().toUpperCase());
      expect(payRes.body.payment.status).toBe('PENDING');
      paymentId = payRes.body.payment.id;

      // Approve as admin
      const approveRes = await request(app)
        .post(`/api/v1/admin/payments/${paymentId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reviewNote: 'Verified in bKash statement' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.payment.status).toBe('APPROVED');
      expect(approveRes.body.user.paidUntil).toBeTruthy();

      // Double-approve must fail with 409
      const doubleApprove = await request(app)
        .post(`/api/v1/admin/payments/${paymentId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(doubleApprove.status).toBe(409);
      expect(doubleApprove.body.error.code).toBe('PAYMENT_ALREADY_REVIEWED');
    });

    it('blocks sync/push when subscription is expired while still allowing sync/pull', async () => {
      const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await prisma.user.update({
        where: { id: lawyerAId },
        data: { trialEndsAt: past, paidUntil: past },
      });

      const pushRes = await request(app)
        .post('/api/v1/sync/push')
        .set('Authorization', `Bearer ${lawyerAToken}`)
        .send({ changes: [] });
      expect(pushRes.status).toBe(403);
      expect(pushRes.body.error.code).toBe('SUBSCRIPTION_EXPIRED');

      const pullRes = await request(app)
        .get('/api/v1/sync/pull?since=0&limit=10')
        .set('Authorization', `Bearer ${lawyerAToken}`);
      expect(pullRes.status).toBe(200);
    });

    it('prevents admin from seeing lawyer case data and supports releases', async () => {
      const userDetail = await request(app)
        .get(`/api/v1/admin/users/${lawyerAId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(userDetail.status).toBe(200);
      expect(userDetail.body.user.cases).toBeUndefined();
      expect(userDetail.body.user.clients).toBeUndefined();
      expect(userDetail.body.user.passwordHash).toBeUndefined();

      const releaseRes = await request(app)
        .post('/api/v1/admin/releases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          versionCode: 9999,
          versionName: '9.9.9',
          minSupportedCode: 1,
          apkUrl: 'https://example.com/casepad-9.9.9.apk',
          sha256: 'a'.repeat(64),
          notes: 'Test release',
        });
      expect(releaseRes.status).toBe(201);

      const versionRes = await request(app).get('/api/v1/app/version');
      expect(versionRes.status).toBe(200);
      expect(versionRes.body.release.versionCode).toBe(9999);
    });
  });
});
