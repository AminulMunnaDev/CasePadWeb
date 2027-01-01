# Backend (Node.js + Express + Prisma + PostgreSQL)

Create an empty PostgreSQL database (`CREATE DATABASE casepad;`). Tables are created via `npx prisma migrate dev --name init`.

## Folder Structure
```
src/
  config/  middleware/{auth, admin, subscription, validate, rateLimit, error}
  modules/{auth, me, sync, documents, payments, admin, app}
  lib/{prisma, r2, jwt, license}
  app.ts  server.ts
prisma/schema.prisma
```

## .env
`DATABASE_URL, JWT_SECRET, LICENSE_PRIVATE_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY, R2_SECRET_KEY, R2_BUCKET, ADMIN_ORIGIN`

## schema.prisma
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  LAWYER
  ADMIN
}
enum PaymentStatus {
  PENDING
  APPROVED
  REJECTED
}
enum CourtType {
  MAGISTRATE
  SESSIONS
  CIVIL
  TRIBUNAL
  HIGH_COURT
  APPELLATE
  OTHER
}
enum CaseStatus {
  ACTIVE
  DISPOSED
  ARCHIVED
}
enum FeeType {
  AGREED
  RECEIVED
  EXPENSE
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  name         String
  phone        String    @unique
  passwordHash String
  role         Role      @default(LAWYER)
  isBlocked    Boolean   @default(false)
  trialEndsAt  DateTime
  paidUntil    DateTime?
  syncSeq      Int       @default(0)
  storageUsed  Int       @default(0)
  createdAt    DateTime  @default(now())

  devices   Device[]
  payments  Payment[]
  clients   Client[]
  cases     Case[]
  hearings  Hearing[]
  fees      FeeEntry[]
  documents Document[]
}

model Device {
  id          String   @id @default(uuid()) @db.Uuid
  userId      String   @db.Uuid
  installId   String
  refreshHash String?
  lastSeenAt  DateTime @default(now())
  user        User     @relation(fields: [userId], references: [id])

  @@unique([userId, installId])
}

model Client {
  id             String    @id @db.Uuid
  userId         String    @db.Uuid
  name           String
  phone          String?
  address        String?
  note           String?
  serverVersion  Int
  lastMutationId String    @db.Uuid
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?
  user           User      @relation(fields: [userId], references: [id])
  cases          Case[]

  @@index([userId, serverVersion])
}

model Case {
  id             String     @id @db.Uuid
  userId         String     @db.Uuid
  clientId       String     @db.Uuid
  caseNumber     String
  caseYear       Int?
  caseType       String
  courtType      CourtType
  courtName      String
  section        String?
  thana          String?
  clientSide     String?
  opponent       String?
  status         CaseStatus @default(ACTIVE)
  note           String?
  serverVersion  Int
  lastMutationId String     @db.Uuid
  updatedAt      DateTime   @updatedAt
  deletedAt      DateTime?
  user           User       @relation(fields: [userId], references: [id])
  client         Client     @relation(fields: [clientId], references: [id])
  hearings       Hearing[]
  fees           FeeEntry[]
  documents      Document[]

  @@index([userId, serverVersion])
}

model Hearing {
  id             String    @id @db.Uuid
  userId         String    @db.Uuid
  caseId         String    @db.Uuid
  date           DateTime  @db.Date
  purpose        String
  outcome        String?
  serverVersion  Int
  lastMutationId String    @db.Uuid
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?
  user           User      @relation(fields: [userId], references: [id])
  case           Case      @relation(fields: [caseId], references: [id])

  @@index([userId, serverVersion])
}

model FeeEntry {
  id             String    @id @db.Uuid
  userId         String    @db.Uuid
  caseId         String    @db.Uuid
  type           FeeType
  amount         Int
  date           DateTime  @db.Date
  note           String?
  serverVersion  Int
  lastMutationId String    @db.Uuid
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?
  user           User      @relation(fields: [userId], references: [id])
  case           Case      @relation(fields: [caseId], references: [id])

  @@index([userId, serverVersion])
}

model Document {
  id             String    @id @db.Uuid
  userId         String    @db.Uuid
  caseId         String    @db.Uuid
  title          String
  mimeType       String
  sizeBytes      Int
  objectKey      String    @unique
  serverVersion  Int
  lastMutationId String    @db.Uuid
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?
  user           User      @relation(fields: [userId], references: [id])
  case           Case      @relation(fields: [caseId], references: [id])

  @@index([userId, serverVersion])
}

model Payment {
  id          String        @id @default(uuid()) @db.Uuid
  userId      String        @db.Uuid
  planId      String        @db.Uuid
  months      Int
  amount      Int
  senderPhone String
  trxId       String        @unique
  status      PaymentStatus @default(PENDING)
  reviewNote  String?
  reviewedAt  DateTime?
  createdAt   DateTime      @default(now())
  user        User          @relation(fields: [userId], references: [id])
  plan        Plan          @relation(fields: [planId], references: [id])
}

model Plan {
  id       String    @id @default(uuid()) @db.Uuid
  months   Int
  price    Int
  isActive Boolean   @default(true)
  payments Payment[]
}

model AppSetting {
  key   String @id
  value String
}

model AppRelease {
  versionCode      Int      @id
  versionName      String
  minSupportedCode Int
  apkUrl           String
  sha256           String
  notes            String?
  createdAt        DateTime @default(now())
}
```

## API (`/api/v1`)
All requests and responses are JSON. Error format: `{ "error": { "code": "...", "message": "..." } }`

| Method | Path | Access | Body / Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | `name`, `phone`, `password`, `installId` |
| POST | `/auth/login` | public | `phone`, `password`, `installId` |
| POST | `/auth/refresh` | public | `refreshToken` (rotates on every call) |
| POST | `/auth/logout` | user | Revoke current device session |
| GET | `/me` | user | Profile, subscription expiry, `licenseToken` |
| GET | `/plans` | user | Active plans and bKash number |
| POST | `/payments` | user | `planId`, `trxId`, `senderPhone` |
| GET | `/payments` | user | Current user's payment history |
| POST | `/sync/push` | active | `changes[]` (max 100 items) |
| GET | `/sync/pull?since=0&limit=500` | user | `changes`, `nextCursor`, `hasMore` |
| POST | `/documents/upload-url` | active | `documentId`, `mimeType`, `sizeBytes` |
| GET | `/documents/:id/download-url` | user | Presigned download URL |
| GET | `/app/version` | public | Latest APK release |
| GET | `/admin/stats` | admin | Dashboard metrics |
| GET | `/admin/payments?status=` | admin | List payments by status |
| POST | `/admin/payments/:id/approve` | admin | Approve pending payment and extend expiry |
| POST | `/admin/payments/:id/reject` | admin | Reject pending payment with `reason` |
| GET | `/admin/users`, `/admin/users/:id` | admin | Search (`q`, `page`) and user detail |
| POST | `/admin/users/:id/{block,unblock,reset-password,reset-devices}` | admin | User management actions |
| GET, POST, PATCH | `/admin/plans`, `/admin/plans/:id` | admin | Manage subscription plans |
| GET, PUT | `/admin/settings` | admin | `bkashNumber` |
| GET, POST | `/admin/releases` | admin | Manage APK releases |

`user` = authenticated; `active` = authenticated + active trial or paid subscription.
There are no separate CRUD APIs for cases or clients; all legal data flows through `/sync`.

## Sync Contract
```json
{ "changes": [ { "entity": "case", "id": "uuid", "mutationId": "uuid",
  "baseVersion": 12, "deleted": false, "data": { } } ] }
```
Response: `{ "applied": [{id, serverVersion}], "conflicts": [{id, server}], "rejected": [{id, code}] }`

For each change, inside a single transaction:
1. Lock the `User` row first so `syncSeq` increments stay strictly ordered.
2. If `lastMutationId` matches, the mutation was already applied — return it in `applied`.
3. If the record belongs to another user, or `clientId`/`caseId` does not belong to the user, return it in `rejected`.
4. If `baseVersion` does not match the current `serverVersion` (0 for new records), return it in `conflicts`.
5. The newly incremented `syncSeq` becomes the record's `serverVersion`.

Processing order: `client` → `case` → `hearing` / `fee` / `document`. Always take `userId` from the auth token, never from the request body.
Pull: query all 5 tables for `serverVersion > since`, merge and sort ascending, return up to `limit` items; include soft-deleted records.

## Security
- Passwords hashed with Argon2; access tokens expire in 15 minutes; store hashed refresh tokens
- Offline license: Ed25519 signature, expiry `min(now + 7 days, subscriptionEnd)`
- Rate limits on login/register/payment, Zod validation on all inputs, Helmet, CORS
- R2 bucket is private; server generates `objectKey` as `userId/documentId`; validate size and MIME type on upload and enforce storage quota
- Payment approval only transitions from `PENDING` inside a single transaction (prevents double extension)
- Normalize `trxId` by trimming whitespace and converting to uppercase
