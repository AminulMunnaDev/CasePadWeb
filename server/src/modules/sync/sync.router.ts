import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { requireActiveSubscription } from '../../middleware/subscription.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import {
  syncPullQuerySchema,
  syncPushSchema,
  type SyncPullQuery,
  type SyncPushInput,
} from './sync.schema.js';
import { pullSyncChanges, pushSyncChanges } from './sync.service.js';

export const syncRouter = Router();

syncRouter.post(
  '/push',
  requireAuth,
  requireActiveSubscription,
  validateBody(syncPushSchema),
  async (req, res) => {
    const userId = req.user!.id;
    const { changes } = req.body as SyncPushInput;

    const result = await pushSyncChanges(userId, changes);
    res.json(result);
  }
);

syncRouter.get(
  '/pull',
  requireAuth,
  validateQuery(syncPullQuerySchema),
  async (req, res) => {
    const userId = req.user!.id;
    const { since, limit } = res.locals.query as SyncPullQuery;

    const result = await pullSyncChanges(userId, since, limit);
    res.json(result);
  }
);
