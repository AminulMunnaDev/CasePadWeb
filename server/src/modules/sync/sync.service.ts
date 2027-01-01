import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { APP_CONSTANTS } from '../../config/env.js';
import { buildDocumentObjectKey } from '../../lib/r2.js';
import {
  caseDataSchema,
  clientDataSchema,
  documentDataSchema,
  feeDataSchema,
  hearingDataSchema,
  type SyncChange,
  type SyncEntity,
} from './sync.schema.js';

const ENTITY_ORDER: Record<SyncEntity, number> = {
  client: 0,
  case: 1,
  hearing: 2,
  fee: 2,
  document: 2,
};

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function serializeClient(record: {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  note: string | null;
  serverVersion: number;
  updatedAt: Date;
  deletedAt: Date | null;
}) {
  return {
    entity: 'client' as const,
    id: record.id,
    serverVersion: record.serverVersion,
    deleted: record.deletedAt !== null,
    updatedAt: record.updatedAt.toISOString(),
    data: {
      name: record.name,
      phone: record.phone,
      address: record.address,
      note: record.note,
    },
  };
}

function serializeCase(record: {
  id: string;
  clientId: string;
  caseNumber: string;
  caseYear: number | null;
  caseType: string;
  courtType: string;
  courtName: string;
  section: string | null;
  thana: string | null;
  clientSide: string | null;
  opponent: string | null;
  status: string;
  note: string | null;
  serverVersion: number;
  updatedAt: Date;
  deletedAt: Date | null;
}) {
  return {
    entity: 'case' as const,
    id: record.id,
    serverVersion: record.serverVersion,
    deleted: record.deletedAt !== null,
    updatedAt: record.updatedAt.toISOString(),
    data: {
      clientId: record.clientId,
      caseNumber: record.caseNumber,
      caseYear: record.caseYear,
      caseType: record.caseType,
      courtType: record.courtType,
      courtName: record.courtName,
      section: record.section,
      thana: record.thana,
      clientSide: record.clientSide,
      opponent: record.opponent,
      status: record.status,
      note: record.note,
    },
  };
}

function serializeHearing(record: {
  id: string;
  caseId: string;
  date: Date;
  purpose: string;
  outcome: string | null;
  serverVersion: number;
  updatedAt: Date;
  deletedAt: Date | null;
}) {
  return {
    entity: 'hearing' as const,
    id: record.id,
    serverVersion: record.serverVersion,
    deleted: record.deletedAt !== null,
    updatedAt: record.updatedAt.toISOString(),
    data: {
      caseId: record.caseId,
      date: formatDateOnly(record.date),
      purpose: record.purpose,
      outcome: record.outcome,
    },
  };
}

function serializeFee(record: {
  id: string;
  caseId: string;
  type: string;
  amount: number;
  date: Date;
  note: string | null;
  serverVersion: number;
  updatedAt: Date;
  deletedAt: Date | null;
}) {
  return {
    entity: 'fee' as const,
    id: record.id,
    serverVersion: record.serverVersion,
    deleted: record.deletedAt !== null,
    updatedAt: record.updatedAt.toISOString(),
    data: {
      caseId: record.caseId,
      type: record.type,
      amount: record.amount,
      date: formatDateOnly(record.date),
      note: record.note,
    },
  };
}

function serializeDocument(record: {
  id: string;
  caseId: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  objectKey: string;
  serverVersion: number;
  updatedAt: Date;
  deletedAt: Date | null;
}) {
  return {
    entity: 'document' as const,
    id: record.id,
    serverVersion: record.serverVersion,
    deleted: record.deletedAt !== null,
    updatedAt: record.updatedAt.toISOString(),
    data: {
      caseId: record.caseId,
      title: record.title,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      objectKey: record.objectKey,
    },
  };
}

type SingleChangeOutcome =
  | { status: 'applied'; id: string; serverVersion: number }
  | { status: 'conflict'; id: string; server: Record<string, unknown> }
  | { status: 'rejected'; id: string; code: string };

async function processSingleChange(
  userId: string,
  change: SyncChange
): Promise<SingleChangeOutcome> {
  return prisma.$transaction(async (tx) => {
    // 1. Lock the User row first so syncSeq and storageUsed are strictly serialized
    const lockedUsers = await tx.$queryRaw<
      Array<{ syncSeq: number; storageUsed: number }>
    >(
      Prisma.sql`SELECT "syncSeq", "storageUsed" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`
    );

    if (lockedUsers.length === 0) {
      return { status: 'rejected', id: change.id, code: 'USER_NOT_FOUND' };
    }
    const lockedUser = lockedUsers[0];

    const allocateNextVersion = async (storageDelta = 0): Promise<number> => {
      const nextStorageUsed = Math.max(0, lockedUser.storageUsed + storageDelta);
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          syncSeq: { increment: 1 },
          storageUsed: nextStorageUsed,
        },
        select: { syncSeq: true },
      });
      return updated.syncSeq;
    };

    const { entity, id, mutationId, baseVersion, deleted, data } = change;

    if (entity === 'client') {
      const existing = await tx.client.findUnique({ where: { id } });
      if (existing) {
        if (existing.userId !== userId) {
          return { status: 'rejected', id, code: 'FORBIDDEN_RECORD' };
        }
        if (existing.lastMutationId === mutationId) {
          return { status: 'applied', id, serverVersion: existing.serverVersion };
        }
        if (existing.serverVersion !== baseVersion) {
          return { status: 'conflict', id, server: serializeClient(existing) };
        }

        if (deleted) {
          const nextVersion = await allocateNextVersion();
          await tx.client.update({
            where: { id },
            data: {
              deletedAt: new Date(),
              serverVersion: nextVersion,
              lastMutationId: mutationId,
            },
          });
          return { status: 'applied', id, serverVersion: nextVersion };
        }

        const parsed = clientDataSchema.safeParse(data);
        if (!parsed.success) {
          return { status: 'rejected', id, code: 'INVALID_DATA' };
        }

        const nextVersion = await allocateNextVersion();
        await tx.client.update({
          where: { id },
          data: {
            name: parsed.data.name,
            phone: parsed.data.phone ?? null,
            address: parsed.data.address ?? null,
            note: parsed.data.note ?? null,
            deletedAt: null,
            serverVersion: nextVersion,
            lastMutationId: mutationId,
          },
        });
        return { status: 'applied', id, serverVersion: nextVersion };
      }

      if (baseVersion !== 0) {
        return { status: 'rejected', id, code: 'NOT_FOUND' };
      }
      if (deleted) {
        return { status: 'rejected', id, code: 'NOT_FOUND' };
      }

      const parsed = clientDataSchema.safeParse(data);
      if (!parsed.success) {
        return { status: 'rejected', id, code: 'INVALID_DATA' };
      }

      const nextVersion = await allocateNextVersion();
      await tx.client.create({
        data: {
          id,
          userId,
          name: parsed.data.name,
          phone: parsed.data.phone ?? null,
          address: parsed.data.address ?? null,
          note: parsed.data.note ?? null,
          serverVersion: nextVersion,
          lastMutationId: mutationId,
        },
      });
      return { status: 'applied', id, serverVersion: nextVersion };
    }

    if (entity === 'case') {
      const existing = await tx.case.findUnique({ where: { id } });
      if (existing) {
        if (existing.userId !== userId) {
          return { status: 'rejected', id, code: 'FORBIDDEN_RECORD' };
        }
        if (existing.lastMutationId === mutationId) {
          return { status: 'applied', id, serverVersion: existing.serverVersion };
        }
        if (existing.serverVersion !== baseVersion) {
          return { status: 'conflict', id, server: serializeCase(existing) };
        }

        if (deleted) {
          const nextVersion = await allocateNextVersion();
          await tx.case.update({
            where: { id },
            data: {
              deletedAt: new Date(),
              serverVersion: nextVersion,
              lastMutationId: mutationId,
            },
          });
          return { status: 'applied', id, serverVersion: nextVersion };
        }

        const parsed = caseDataSchema.safeParse(data);
        if (!parsed.success) {
          return { status: 'rejected', id, code: 'INVALID_DATA' };
        }

        const parentClient = await tx.client.findFirst({
          where: { id: parsed.data.clientId, userId },
          select: { id: true },
        });
        if (!parentClient) {
          return { status: 'rejected', id, code: 'INVALID_PARENT' };
        }

        const nextVersion = await allocateNextVersion();
        await tx.case.update({
          where: { id },
          data: {
            clientId: parsed.data.clientId,
            caseNumber: parsed.data.caseNumber,
            caseYear: parsed.data.caseYear ?? null,
            caseType: parsed.data.caseType,
            courtType: parsed.data.courtType,
            courtName: parsed.data.courtName,
            section: parsed.data.section ?? null,
            thana: parsed.data.thana ?? null,
            clientSide: parsed.data.clientSide ?? null,
            opponent: parsed.data.opponent ?? null,
            status: parsed.data.status,
            note: parsed.data.note ?? null,
            deletedAt: null,
            serverVersion: nextVersion,
            lastMutationId: mutationId,
          },
        });
        return { status: 'applied', id, serverVersion: nextVersion };
      }

      if (baseVersion !== 0 || deleted) {
        return { status: 'rejected', id, code: 'NOT_FOUND' };
      }

      const parsed = caseDataSchema.safeParse(data);
      if (!parsed.success) {
        return { status: 'rejected', id, code: 'INVALID_DATA' };
      }

      const parentClient = await tx.client.findFirst({
        where: { id: parsed.data.clientId, userId },
        select: { id: true },
      });
      if (!parentClient) {
        return { status: 'rejected', id, code: 'INVALID_PARENT' };
      }

      const nextVersion = await allocateNextVersion();
      await tx.case.create({
        data: {
          id,
          userId,
          clientId: parsed.data.clientId,
          caseNumber: parsed.data.caseNumber,
          caseYear: parsed.data.caseYear ?? null,
          caseType: parsed.data.caseType,
          courtType: parsed.data.courtType,
          courtName: parsed.data.courtName,
          section: parsed.data.section ?? null,
          thana: parsed.data.thana ?? null,
          clientSide: parsed.data.clientSide ?? null,
          opponent: parsed.data.opponent ?? null,
          status: parsed.data.status,
          note: parsed.data.note ?? null,
          serverVersion: nextVersion,
          lastMutationId: mutationId,
        },
      });
      return { status: 'applied', id, serverVersion: nextVersion };
    }

    if (entity === 'hearing') {
      const existing = await tx.hearing.findUnique({ where: { id } });
      if (existing) {
        if (existing.userId !== userId) {
          return { status: 'rejected', id, code: 'FORBIDDEN_RECORD' };
        }
        if (existing.lastMutationId === mutationId) {
          return { status: 'applied', id, serverVersion: existing.serverVersion };
        }
        if (existing.serverVersion !== baseVersion) {
          return { status: 'conflict', id, server: serializeHearing(existing) };
        }

        if (deleted) {
          const nextVersion = await allocateNextVersion();
          await tx.hearing.update({
            where: { id },
            data: {
              deletedAt: new Date(),
              serverVersion: nextVersion,
              lastMutationId: mutationId,
            },
          });
          return { status: 'applied', id, serverVersion: nextVersion };
        }

        const parsed = hearingDataSchema.safeParse(data);
        if (!parsed.success) {
          return { status: 'rejected', id, code: 'INVALID_DATA' };
        }

        const parentCase = await tx.case.findFirst({
          where: { id: parsed.data.caseId, userId },
          select: { id: true },
        });
        if (!parentCase) {
          return { status: 'rejected', id, code: 'INVALID_PARENT' };
        }

        const nextVersion = await allocateNextVersion();
        await tx.hearing.update({
          where: { id },
          data: {
            caseId: parsed.data.caseId,
            date: parseDateOnly(parsed.data.date),
            purpose: parsed.data.purpose,
            outcome: parsed.data.outcome ?? null,
            deletedAt: null,
            serverVersion: nextVersion,
            lastMutationId: mutationId,
          },
        });
        return { status: 'applied', id, serverVersion: nextVersion };
      }

      if (baseVersion !== 0 || deleted) {
        return { status: 'rejected', id, code: 'NOT_FOUND' };
      }

      const parsed = hearingDataSchema.safeParse(data);
      if (!parsed.success) {
        return { status: 'rejected', id, code: 'INVALID_DATA' };
      }

      const parentCase = await tx.case.findFirst({
        where: { id: parsed.data.caseId, userId },
        select: { id: true },
      });
      if (!parentCase) {
        return { status: 'rejected', id, code: 'INVALID_PARENT' };
      }

      const nextVersion = await allocateNextVersion();
      await tx.hearing.create({
        data: {
          id,
          userId,
          caseId: parsed.data.caseId,
          date: parseDateOnly(parsed.data.date),
          purpose: parsed.data.purpose,
          outcome: parsed.data.outcome ?? null,
          serverVersion: nextVersion,
          lastMutationId: mutationId,
        },
      });
      return { status: 'applied', id, serverVersion: nextVersion };
    }

    if (entity === 'fee') {
      const existing = await tx.feeEntry.findUnique({ where: { id } });
      if (existing) {
        if (existing.userId !== userId) {
          return { status: 'rejected', id, code: 'FORBIDDEN_RECORD' };
        }
        if (existing.lastMutationId === mutationId) {
          return { status: 'applied', id, serverVersion: existing.serverVersion };
        }
        if (existing.serverVersion !== baseVersion) {
          return { status: 'conflict', id, server: serializeFee(existing) };
        }

        if (deleted) {
          const nextVersion = await allocateNextVersion();
          await tx.feeEntry.update({
            where: { id },
            data: {
              deletedAt: new Date(),
              serverVersion: nextVersion,
              lastMutationId: mutationId,
            },
          });
          return { status: 'applied', id, serverVersion: nextVersion };
        }

        const parsed = feeDataSchema.safeParse(data);
        if (!parsed.success) {
          return { status: 'rejected', id, code: 'INVALID_DATA' };
        }

        const parentCase = await tx.case.findFirst({
          where: { id: parsed.data.caseId, userId },
          select: { id: true },
        });
        if (!parentCase) {
          return { status: 'rejected', id, code: 'INVALID_PARENT' };
        }

        const nextVersion = await allocateNextVersion();
        await tx.feeEntry.update({
          where: { id },
          data: {
            caseId: parsed.data.caseId,
            type: parsed.data.type,
            amount: parsed.data.amount,
            date: parseDateOnly(parsed.data.date),
            note: parsed.data.note ?? null,
            deletedAt: null,
            serverVersion: nextVersion,
            lastMutationId: mutationId,
          },
        });
        return { status: 'applied', id, serverVersion: nextVersion };
      }

      if (baseVersion !== 0 || deleted) {
        return { status: 'rejected', id, code: 'NOT_FOUND' };
      }

      const parsed = feeDataSchema.safeParse(data);
      if (!parsed.success) {
        return { status: 'rejected', id, code: 'INVALID_DATA' };
      }

      const parentCase = await tx.case.findFirst({
        where: { id: parsed.data.caseId, userId },
        select: { id: true },
      });
      if (!parentCase) {
        return { status: 'rejected', id, code: 'INVALID_PARENT' };
      }

      const nextVersion = await allocateNextVersion();
      await tx.feeEntry.create({
        data: {
          id,
          userId,
          caseId: parsed.data.caseId,
          type: parsed.data.type,
          amount: parsed.data.amount,
          date: parseDateOnly(parsed.data.date),
          note: parsed.data.note ?? null,
          serverVersion: nextVersion,
          lastMutationId: mutationId,
        },
      });
      return { status: 'applied', id, serverVersion: nextVersion };
    }

    // entity === 'document'
    const existing = await tx.document.findUnique({ where: { id } });
    if (existing) {
      if (existing.userId !== userId) {
        return { status: 'rejected', id, code: 'FORBIDDEN_RECORD' };
      }
      if (existing.lastMutationId === mutationId) {
        return { status: 'applied', id, serverVersion: existing.serverVersion };
      }
      if (existing.serverVersion !== baseVersion) {
        return { status: 'conflict', id, server: serializeDocument(existing) };
      }

      if (deleted) {
        const storageDelta = existing.deletedAt === null ? -existing.sizeBytes : 0;
        const nextVersion = await allocateNextVersion(storageDelta);
        await tx.document.update({
          where: { id },
          data: {
            deletedAt: new Date(),
            serverVersion: nextVersion,
            lastMutationId: mutationId,
          },
        });
        return { status: 'applied', id, serverVersion: nextVersion };
      }

      const parsed = documentDataSchema.safeParse(data);
      if (
        !parsed.success ||
        !APP_CONSTANTS.ALLOWED_DOCUMENT_MIME_TYPES.has(parsed.data.mimeType)
      ) {
        return { status: 'rejected', id, code: 'INVALID_DATA' };
      }

      const parentCase = await tx.case.findFirst({
        where: { id: parsed.data.caseId, userId },
        select: { id: true },
      });
      if (!parentCase) {
        return { status: 'rejected', id, code: 'INVALID_PARENT' };
      }

      const prevCountedSize = existing.deletedAt === null ? existing.sizeBytes : 0;
      const storageDelta = parsed.data.sizeBytes - prevCountedSize;
      if (lockedUser.storageUsed + storageDelta > APP_CONSTANTS.MAX_STORAGE_BYTES) {
        return { status: 'rejected', id, code: 'STORAGE_QUOTA_EXCEEDED' };
      }

      const nextVersion = await allocateNextVersion(storageDelta);
      await tx.document.update({
        where: { id },
        data: {
          caseId: parsed.data.caseId,
          title: parsed.data.title,
          mimeType: parsed.data.mimeType,
          sizeBytes: parsed.data.sizeBytes,
          objectKey: buildDocumentObjectKey(userId, id),
          deletedAt: null,
          serverVersion: nextVersion,
          lastMutationId: mutationId,
        },
      });
      return { status: 'applied', id, serverVersion: nextVersion };
    }

    if (baseVersion !== 0 || deleted) {
      return { status: 'rejected', id, code: 'NOT_FOUND' };
    }

    const parsed = documentDataSchema.safeParse(data);
    if (
      !parsed.success ||
      !APP_CONSTANTS.ALLOWED_DOCUMENT_MIME_TYPES.has(parsed.data.mimeType)
    ) {
      return { status: 'rejected', id, code: 'INVALID_DATA' };
    }

    const parentCase = await tx.case.findFirst({
      where: { id: parsed.data.caseId, userId },
      select: { id: true },
    });
    if (!parentCase) {
      return { status: 'rejected', id, code: 'INVALID_PARENT' };
    }

    if (lockedUser.storageUsed + parsed.data.sizeBytes > APP_CONSTANTS.MAX_STORAGE_BYTES) {
      return { status: 'rejected', id, code: 'STORAGE_QUOTA_EXCEEDED' };
    }

    const nextVersion = await allocateNextVersion(parsed.data.sizeBytes);
    await tx.document.create({
      data: {
        id,
        userId,
        caseId: parsed.data.caseId,
        title: parsed.data.title,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        objectKey: buildDocumentObjectKey(userId, id),
        serverVersion: nextVersion,
        lastMutationId: mutationId,
      },
    });
    return { status: 'applied', id, serverVersion: nextVersion };
  });
}

export async function pushSyncChanges(userId: string, changes: SyncChange[]) {
  // Enforce parent-before-child ordering: client -> case -> hearing/fee/document
  const ordered = changes
    .map((change, index) => ({ change, index }))
    .sort((a, b) => {
      const diff = ENTITY_ORDER[a.change.entity] - ENTITY_ORDER[b.change.entity];
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((item) => item.change);

  const applied: Array<{ id: string; serverVersion: number }> = [];
  const conflicts: Array<{ id: string; server: Record<string, unknown> }> = [];
  const rejected: Array<{ id: string; code: string }> = [];

  for (const change of ordered) {
    const outcome = await processSingleChange(userId, change);
    if (outcome.status === 'applied') {
      applied.push({ id: outcome.id, serverVersion: outcome.serverVersion });
    } else if (outcome.status === 'conflict') {
      conflicts.push({ id: outcome.id, server: outcome.server });
    } else {
      rejected.push({ id: outcome.id, code: outcome.code });
    }
  }

  return { applied, conflicts, rejected };
}

export async function pullSyncChanges(userId: string, since: number, limit: number) {
  const take = limit + 1;

  const [clients, cases, hearings, fees, documents] = await Promise.all([
    prisma.client.findMany({
      where: { userId, serverVersion: { gt: since } },
      orderBy: { serverVersion: 'asc' },
      take,
    }),
    prisma.case.findMany({
      where: { userId, serverVersion: { gt: since } },
      orderBy: { serverVersion: 'asc' },
      take,
    }),
    prisma.hearing.findMany({
      where: { userId, serverVersion: { gt: since } },
      orderBy: { serverVersion: 'asc' },
      take,
    }),
    prisma.feeEntry.findMany({
      where: { userId, serverVersion: { gt: since } },
      orderBy: { serverVersion: 'asc' },
      take,
    }),
    prisma.document.findMany({
      where: { userId, serverVersion: { gt: since } },
      orderBy: { serverVersion: 'asc' },
      take,
    }),
  ]);

  const merged = [
    ...clients.map(serializeClient),
    ...cases.map(serializeCase),
    ...hearings.map(serializeHearing),
    ...fees.map(serializeFee),
    ...documents.map(serializeDocument),
  ].sort((a, b) => a.serverVersion - b.serverVersion);

  const hasMore = merged.length > limit;
  const changes = hasMore ? merged.slice(0, limit) : merged;
  const nextCursor =
    changes.length > 0 ? changes[changes.length - 1].serverVersion : since;

  return {
    changes,
    nextCursor,
    hasMore,
  };
}
