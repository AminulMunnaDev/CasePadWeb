import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { Errors } from './errors.js';

let s3Client: S3Client | null = null;

function isR2Configured(): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY && env.R2_SECRET_KEY && env.R2_BUCKET
  );
}

function getR2Client(): S3Client {
  if (!isR2Configured()) {
    throw Errors.serviceUnavailable(
      'STORAGE_NOT_CONFIGURED',
      'Document storage is not configured on the server'
    );
  }
  if (!s3Client) {
    s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY,
        secretAccessKey: env.R2_SECRET_KEY,
      },
    });
  }
  return s3Client;
}

export function buildDocumentObjectKey(userId: string, documentId: string): string {
  return `${userId}/${documentId}`;
}

export async function createDocumentUploadUrl(params: {
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: params.objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 900,
  });
}

export async function createDocumentDownloadUrl(params: {
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: params.objectKey,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 900,
  });
}
