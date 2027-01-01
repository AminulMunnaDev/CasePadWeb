import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { Role } from '@prisma/client';
import { APP_CONSTANTS, env } from '../config/env.js';

const jwtSecretKey = new TextEncoder().encode(env.JWT_SECRET);

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  deviceId?: string;
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const jwt = new SignJWT({
    role: payload.role,
    ...(payload.deviceId ? { deviceId: payload.deviceId } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${APP_CONSTANTS.ACCESS_TOKEN_TTL_SECONDS}s`);

  return jwt.sign(jwtSecretKey);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, jwtSecretKey, {
    algorithms: ['HS256'],
  });

  if (!payload.sub || typeof payload.role !== 'string') {
    throw new Error('Invalid access token payload');
  }

  return {
    sub: payload.sub,
    role: payload.role as Role,
    deviceId: typeof payload.deviceId === 'string' ? payload.deviceId : undefined,
  };
}

export function generateRefreshToken(deviceId: string): string {
  const secret = crypto.randomBytes(32).toString('hex');
  return `${deviceId}.${secret}`;
}

export function parseRefreshToken(token: string): { deviceId: string; secret: string } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return null;
  }
  const deviceId = token.slice(0, dotIdx);
  const secret = token.slice(dotIdx + 1);
  if (!deviceId || secret.length < 32) {
    return null;
  }
  return { deviceId, secret };
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyRefreshTokenHash(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashRefreshToken(token), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}
