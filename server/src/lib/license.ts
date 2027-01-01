import crypto from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';
import type { Role } from '@prisma/client';
import { APP_CONSTANTS, env } from '../config/env.js';

type KeyLike = Awaited<ReturnType<typeof importPKCS8>>;

let cachedPrivateKey: Promise<KeyLike> | null = null;

function getPrivateKey(): Promise<KeyLike> {
  if (!cachedPrivateKey) {
    cachedPrivateKey = importPKCS8(env.LICENSE_PRIVATE_KEY, 'EdDSA');
  }
  return cachedPrivateKey;
}

export function getActiveUntil(trialEndsAt: Date, paidUntil: Date | null): Date {
  if (!paidUntil) {
    return trialEndsAt;
  }
  return paidUntil.getTime() > trialEndsAt.getTime() ? paidUntil : trialEndsAt;
}

export function isSubscriptionActive(
  role: Role,
  trialEndsAt: Date,
  paidUntil: Date | null,
  now = new Date()
): boolean {
  if (role === 'ADMIN') {
    return true;
  }
  return getActiveUntil(trialEndsAt, paidUntil).getTime() > now.getTime();
}

export async function signLicenseToken(params: {
  userId: string;
  role: Role;
  trialEndsAt: Date;
  paidUntil: Date | null;
}): Promise<string | null> {
  const now = new Date();
  const activeUntil = getActiveUntil(params.trialEndsAt, params.paidUntil);

  if (params.role !== 'ADMIN' && activeUntil.getTime() <= now.getTime()) {
    return null;
  }

  const maxOfflineExpiry = new Date(
    now.getTime() + APP_CONSTANTS.LICENSE_MAX_OFFLINE_DAYS * 24 * 60 * 60 * 1000
  );
  const licenseExpiresAt =
    params.role === 'ADMIN'
      ? maxOfflineExpiry
      : new Date(Math.min(maxOfflineExpiry.getTime(), activeUntil.getTime()));

  const privateKey = await getPrivateKey();
  const expSeconds = Math.floor(licenseExpiresAt.getTime() / 1000);

  return new SignJWT({
    role: params.role,
    activeUntil: activeUntil.toISOString(),
  })
    .setProtectedHeader({ alg: 'EdDSA' })
    .setSubject(params.userId)
    .setIssuedAt()
    .setExpirationTime(expSeconds)
    .sign(privateKey);
}

export function getLicensePublicKeyPem(): string {
  const privateKeyObj = crypto.createPrivateKey(env.LICENSE_PRIVATE_KEY);
  const publicKeyObj = crypto.createPublicKey(privateKeyObj);
  return publicKeyObj.export({ type: 'spki', format: 'pem' }).toString();
}
