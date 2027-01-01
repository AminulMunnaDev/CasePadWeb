# Implementation Plan
Estimated for one developer; adjust to your own pace. Total estimate: ~7–8 weeks.

| Step | Work | Done When | Weeks |
|---|---|---|---|
| 1 | Project setup, DB, migration, plan & admin seed | Tables created | 0.5 |
| 2 | Auth, device limit, offline license | Tests pass | 1 |
| 3 | Sync push/pull | User isolation, idempotent retry, and conflict tests pass | 1 |
| 4 | R2, payments, admin API | Approving payment extends expiry | 0.5 |
| 5 | Android app: structure, Room, login | Launches offline | 1 |
| 6 | Clients, cases, hearings, fees, reminders | All features work without internet | 1.5 |
| 7 | Sync, documents, PDF, payments, app update | Restores cleanly on a new phone | 1.5 |
| 8 | Admin web | Payments can be approved from mobile too | 0.5 |
| 9 | Deploy, backups, 5–10 pilot lawyers | Bugs fixed | Ongoing |

## Pre-Release Checklist
- [ ] Back up Android signing key in two separate places
- [ ] Complete Android developer verification registration
- [ ] Daily automated DB backups, verified with at least one restore test
- [ ] Test in-app APK update over an older installed APK
- [ ] Publish Privacy Policy and Terms of Service

## Initial Backend Setup
```
mkdir server && cd server && npm init -y
npm i express @prisma/client@6 zod argon2 jose helmet cors
npm i -D typescript tsx prisma@6 @types/node @types/express @types/cors
npx prisma init
```
