import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { Errors } from '../../lib/errors.js';
import { APP_CONSTANTS } from '../../config/env.js';
import {
  buildDocumentObjectKey,
  createDocumentDownloadUrl,
  createDocumentUploadUrl,
} from '../../lib/r2.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireActiveSubscription } from '../../middleware/subscription.js';
import { validateBody, validateParams } from '../../middleware/validate.js';

export const documentsRouter = Router();

const uploadUrlSchema = z.object({
  documentId: z.string().uuid('Invalid documentId'),
  mimeType: z
    .string()
    .trim()
    .refine((m) => APP_CONSTANTS.ALLOWED_DOCUMENT_MIME_TYPES.has(m), {
      message: 'Unsupported file type. Allowed: JPEG, PNG, WEBP, PDF',
    }),
  sizeBytes: z
    .number()
    .int()
    .positive('File size must be positive')
    .max(
      APP_CONSTANTS.MAX_DOCUMENT_SIZE_BYTES,
      `Maximum file size is ${APP_CONSTANTS.MAX_DOCUMENT_SIZE_BYTES} bytes`
    ),
});

const documentIdParamSchema = z.object({
  id: z.string().uuid('Invalid document id'),
});

documentsRouter.post(
  '/upload-url',
  requireAuth,
  requireActiveSubscription,
  validateBody(uploadUrlSchema),
  async (req, res) => {
    const userId = req.user!.id;
    const { documentId, mimeType, sizeBytes } = req.body as z.infer<typeof uploadUrlSchema>;

    const [user, existingDoc] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { storageUsed: true },
      }),
      prisma.document.findUnique({
        where: { id: documentId },
        select: { userId: true, sizeBytes: true, deletedAt: true },
      }),
    ]);

    if (!user) {
      throw Errors.unauthorized();
    }

    if (existingDoc && existingDoc.userId !== userId) {
      throw Errors.forbidden('FORBIDDEN_DOCUMENT', 'Document ID belongs to another account');
    }

    const existingCounted =
      existingDoc && existingDoc.deletedAt === null ? existingDoc.sizeBytes : 0;
    const projectedUsage = user.storageUsed - existingCounted + sizeBytes;
    if (projectedUsage > APP_CONSTANTS.MAX_STORAGE_BYTES) {
      throw Errors.forbidden(
        'STORAGE_QUOTA_EXCEEDED',
        'Storage limit (500 MB) exceeded'
      );
    }

    const objectKey = buildDocumentObjectKey(userId, documentId);
    const expiresIn = 900;
    const uploadUrl = await createDocumentUploadUrl({
      objectKey,
      mimeType,
      sizeBytes,
      expiresInSeconds: expiresIn,
    });

    res.json({
      uploadUrl,
      objectKey,
      expiresIn,
    });
  }
);

documentsRouter.get(
  '/:id/download-url',
  requireAuth,
  validateParams(documentIdParamSchema),
  async (req, res) => {
    const userId = req.user!.id;
    const { id } = res.locals.params as z.infer<typeof documentIdParamSchema>;

    const doc = await prisma.document.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
      select: {
        id: true,
        objectKey: true,
        mimeType: true,
        title: true,
        sizeBytes: true,
      },
    });

    if (!doc) {
      throw Errors.notFound('DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const expiresIn = 900;
    const downloadUrl = await createDocumentDownloadUrl({
      objectKey: doc.objectKey,
      expiresInSeconds: expiresIn,
    });

    res.json({
      downloadUrl,
      objectKey: doc.objectKey,
      mimeType: doc.mimeType,
      title: doc.title,
      sizeBytes: doc.sizeBytes,
      expiresIn,
    });
  }
);
