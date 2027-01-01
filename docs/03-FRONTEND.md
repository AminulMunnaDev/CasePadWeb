# Frontend

## A. Android (Kotlin + Jetpack Compose)
**Architecture:** MVVM with unidirectional data flow. UI → ViewModel → Repository → Room (single source of truth) ↔ SyncWorker ↔ Ktor.

```
app/src/main/java/.../
  core/{database, network, datastore, security, ui}
  data/{repository, sync}
  domain/{model, usecase}
  feature/{auth, home, clients, cases, hearings, fees, documents, subscription, settings}
  worker/{SyncWorker, UploadWorker, ReminderWorker}
  di/
```

### Screens
| Screen | Key Features |
|---|---|
| Login / Register | Phone, password |
| Home | Today / Tomorrow, date picker, sync status |
| Case list | Search, filters |
| Case detail | Tabs: Info, Hearings, Fees, Documents |
| Forms | Case, Client, Hearing, Fee |
| Subscription | Plans, bKash TrxID submission, payment history |
| Settings | App lock, sync, restore, app update, logout |

### Room Database
Mirror the 5 server tables (`clients`, `cases`, `hearings`, `fee_entries`, `documents`) + on each table include `syncState` (`PENDING` / `SYNCED` / `CONFLICT`), `serverVersion`, `mutationId`, `deletedAt`. Include `localPath` on `documents`. Keep a separate `sync_meta(cursor)` table.
- Generate a new `mutationId` on every local edit; keep the same `mutationId` when retrying a failed push.
- If a record is edited again while a push is in flight, keep its state as `PENDING`.
- Compute the next hearing date from the `hearings` table rather than storing a separate column on `cases`.

### Important Rules
- Database encryption: SQLCipher, storing the passphrase via Android Keystore.
- Store document files in the app's private storage; set `allowBackup=false`.
- Verify `licenseToken` signature offline using the embedded Ed25519 public key; if the device clock is rolled back, require online verification.
- Request notification permission on Android 13+ (`POST_NOTIFICATIONS`).
- Bengali PDF generation: `PdfDocument` + `StaticLayout`.
- Before switching accounts, sync `PENDING` local changes or warn the user about unsynced data.

### UI & Design Direction (Monochrome Black & White + Smooth UX)
- **Visual Style:** Minimalist, high-contrast monochrome (black, white, and neutral grays) inspired by clean editorial / legal ledger design. Disable Material 3 `dynamicColor`; no gradients or colorful cards.
- **Color Palette:** Light (`#FAFAFA` background, `#FFFFFF` cards, `#0A0A0A` primary ink/CTA, `#525252` secondary text, `#E5E5E5` 1dp hairline borders) and Dark (`#09090B` background, `#141417` cards, `#FAFAFA` primary, `#A1A1AA` secondary, `#27272A` borders). Reserve muted crimson (`#B91C1C`) strictly for destructive actions and validation errors.
- **Smooth Performance & Motion:** Edge-to-edge layout, `1dp` hairline borders instead of heavy drop shadows, tabular numerals (`tnum`) for dates/case numbers/fees, `48dp` minimum touch targets, stable `key` + `contentType` + `@Immutable` state on all `LazyColumn` lists, and fast `150–220ms` `FastOutSlowInEasing` transitions.

## B. Admin Web (React + TypeScript + Vite)
| Route | Purpose |
|---|---|
| `/login` | Admin login |
| `/` | Dashboard statistics |
| `/payments` | Pending payment list, Approve / Reject |
| `/users`, `/users/:id` | Search, subscription expiry, block/unblock, password & device reset |
| `/releases` | App version, APK URL, SHA-256 checksum |
| `/settings` | bKash number, subscription plans |

Matches the same monochrome black-and-white design system (`#FAFAFA` canvas, `#FFFFFF` bordered cards, `#0A0A0A` primary actions, muted crimson only for destructive/error states), with skeleton loading states, empty/error states, and confirmation modals before approving payments.
