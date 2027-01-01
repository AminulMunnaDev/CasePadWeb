# PRD: CasePad — Lawyer Case Diary

## Problem & Goal
With paper diaries, court dates are easily missed and searching old case records or documents takes too long. Goal: a simple, offline-first digital case diary for lawyers.

## Users
- **Lawyer** (Android app): Judge Court, Lower Court, High Court
- **Admin** (Web): System administrator

## App Features (V1)
1. Phone number and password registration / login
2. Clients: name, phone, address, note
3. Cases: case number, year, case type, court, section, police station (thana), client side, opponent, status
4. Hearings (dates): date, purpose, outcome, full history
5. Case list for Today / Tomorrow / any selected date
6. Reminder notifications
7. Fees: agreed, received, balance due (plus expenses)
8. Photo and PDF documents
9. Search and filter
10. PDF export: daily cause list, case details, fee ledger
11. Sync and data restore
12. Subscription and manual bKash TrxID submission
13. App lock and in-app APK update

## Admin Features (V1)
- Dashboard: total users, active, expired, pending payments, monthly revenue
- Approve / reject payments
- Search users, block/unblock, reset password, reset devices
- Manage bKash number, subscription plans, and new APK releases
- Admin **must not** be able to view lawyers' case data

## Subscription Rules
- 30-day free trial
- Plans: 1 month ৳50, 6 months ৳300, 12 months ৳600
- After expiry: viewing, exporting data, and generating PDFs continue to work; creating/editing data is disabled (read-only)
- Maximum 2 devices per account
- 500 MB storage limit per user

## Out of Scope for V1
SMS OTP, junior/clerk (muhuri) login, automated payment gateway, automatic High Court cause list fetching, iOS.

## Success Metrics
50%+ active in week 4 of trial, 30%+ conversion to paid after trial (initial target, to be refined later).
