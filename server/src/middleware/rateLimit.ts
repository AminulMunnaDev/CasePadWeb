import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const isTest = env.NODE_ENV === 'test';

function createLimiter(windowMs: number, max: number) {
  return rateLimit({
    windowMs,
    max: isTest ? 10000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests, please try again later',
      },
    },
  });
}

// Strict limits for authentication endpoints (login / register / refresh)
export const authRateLimiter = createLimiter(15 * 60 * 1000, 20);

// Strict limits for payment submissions
export const paymentRateLimiter = createLimiter(15 * 60 * 1000, 10);

// General API rate limit
export const apiRateLimiter = createLimiter(15 * 60 * 1000, 300);
