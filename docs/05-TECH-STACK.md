# Tech Stack

## Backend
| Concern | Tool |
|---|---|
| Runtime | Node.js LTS, TypeScript |
| Framework | Express 5 |
| ORM | Prisma 6 (`npm i prisma@6 @prisma/client@6`; schema is written for this version) |
| Database | PostgreSQL |
| Validation / Security | Zod, argon2, jose, helmet, cors, express-rate-limit |
| File Storage | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` (Cloudflare R2) |
| Logging / Testing | pino, Vitest, Supertest |

Drizzle is not needed; Prisma alone is sufficient.

## Admin Web
React, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Tailwind CSS.

## Android
Kotlin, Jetpack Compose (Material 3), Navigation Compose, Hilt, Coroutines/Flow, Room + SQLCipher, DataStore, WorkManager, Ktor Client (OkHttp engine), kotlinx.serialization, Coil, CameraX or system camera, BiometricPrompt, R8. Testing: JUnit, Room migration tests.

## Hosting
| Stage | API | Database | Files | Web |
|---|---|---|---|---|
| Trial | Render Free | Neon Free | Cloudflare R2 | Cloudflare Pages |
| Paid | VPS (Docker, Caddy) | PostgreSQL on VPS | Cloudflare R2 | Cloudflare Pages |
