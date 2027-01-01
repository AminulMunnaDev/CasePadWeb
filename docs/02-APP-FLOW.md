# App Flow

## Android App
```mermaid
flowchart TD
  A[App Launch] --> B{Logged in?}
  B -- No --> C[Register / Login] --> R[Initial Sync]
  B -- Yes --> D{License active?}
  R --> H[Home: Today's Cases]
  D -- Yes --> H
  D -- No --> E[Read-Only + Payment]
  H --> M[Cases] --> N[Hearings / Fees / Documents]
  H --> K[Clients]
  H --> S[Settings: Sync, Plan, Lock]
```

## Payment Flow
1. The app displays available plans and the receiving bKash number.
2. The lawyer sends money via bKash and submits the TrxID and their sender bKash number. Status: `PENDING`.
3. The admin verifies against the bKash statement and Approves or Rejects.
4. On Approve, new expiry = `max(now, currentExpiry) + plan.months`.
5. The app fetches the updated `licenseToken` from `/me`.

## Sync Flow
Write to Room (`PENDING`) → upload document files → `push` → `pull` → `SYNCED`.
On conflict (`CONFLICT`), the user chooses "Keep Mine" or "Use Server's".

## App Update Flow
`GET /app/version` → if newer version exists, show update dialog → download APK → verify SHA-256 → launch Android system installer.

## Admin Flow
Login → Dashboard → Pending Payments → Approve/Reject; or manage Users / Settings / Releases.
