import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';

export const appVersionRouter = Router();

appVersionRouter.get('/version', async (_req, res) => {
  const latest = await prisma.appRelease.findFirst({
    orderBy: { versionCode: 'desc' },
  });

  res.json({ release: latest });
});
