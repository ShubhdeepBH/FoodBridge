# FoodBridge — Testing & Live Demonstration Guide

This guide gives the three team members a step-by-step sequence to run, explain, and demonstrate all **15 automated Jest + Supertest API tests** alongside the running FoodBridge application during evaluation.

---

## Quick Run Commands

Run all 15 tests (recommended during evaluation):

```bash
cd server
npm test
```

Run individual suites one teammate at a time:

```bash
cd server
npx jest tests/auth.test.js --runInBand
npx jest tests/donations.test.js --runInBand
npx jest tests/adminAndRoles.test.js --runInBand
```

---

## Why the Test Setup Is Safe for Evaluation

Before walking through test cases, briefly highlight these three architectural points:
1. **No Production Database Mutation:** [`server/tests/setupEnv.js`](../server/tests/setupEnv.js) deletes `MONGODB_URI` and [`server/tests/setup.js`](../server/tests/setup.js) blocks `mongoose.connect`, running all operations against an isolated in-memory store ([`server/tests/helpers/mockDb.js`](../server/tests/helpers/mockDb.js)).
2. **Real Middleware, Validation & Security:** Requests still pass through the real Express app ([`server/server.js`](../server/server.js)), real JWT verification (`protect` and `authorizeRoles`), real `bcrypt` password hashing, and real Mongoose schema `.validate()` rules.
3. **Clean Per-Test Isolation:** `beforeEach` and `afterEach` call `resetMockDb()`, ensuring every test runs independently regardless of order.

---

## Demonstration Sequence (15 Tests Split 5 / 5 / 5)

### Part 1: Authentication — Shubhdeep (TC01–TC05)
- **File to open:** `server/tests/auth.test.js`
- **Command to run (optional focused demo):**
  ```bash
  cd server
  npx jest tests/auth.test.js --runInBand
  ```
- **Tests to explain & demonstrate:**
  - **TC01 (User Registration):** Shows `POST /api/auth/register` normalizes email, hashes password with `bcrypt`, returns HTTP `201`, and never sends `password` in JSON.
  - **TC02 (Duplicate Email Rejection):** Shows duplicate registration returns HTTP `409 Conflict` (`11000` duplicate key handling) even with uppercase email input.
  - **TC03 (Valid Login):** Shows `POST /api/auth/login` returns HTTP `200`, signed JWT containing `{ id, role }`, and safe user object.
  - **TC04 (Incorrect Password Rejection):** Shows wrong password returns HTTP `401` (`"Invalid email or password"`) without leaking whether email exists or issuing a token.
  - **TC05 (Protected Route JWT Guard):** Shows missing or malformed `Bearer` tokens are rejected with HTTP `401` across donation and admin routes.

---

### Part 2: Donation Workflows — Akhil (TC06–TC10)
- **File to open:** `server/tests/donations.test.js`
- **Command to run (optional focused demo):**
  ```bash
  cd server
  npx jest tests/donations.test.js --runInBand
  ```
- **Tests to explain & demonstrate:**
  - **TC06 (Create Donation):** Shows `POST /api/donations` enforces `status: "available"` and derives `donor`/`donorName` from the verified JWT—ignoring spoofed client fields.
  - **TC07 (Claim Available Donation):** Shows NGO claiming via `POST /api/donations/:id/claim` sets `status: "requested"`, records `claimedBy`/`claimedAt`, and notifies the donor (`donation_claimed`).
  - **TC08 (Prevent Double Claiming):** Shows a second NGO claiming the same donation receives HTTP `409 Conflict` via atomic conditional update (`{ _id, status: "available" }`).
  - **TC09 (NGO Request History):** Shows `GET /api/donations/my-requests` returns only donations claimed by the logged-in NGO.
  - **TC10 (Authorized Status Completion):** Shows an unrelated NGO receives `403`, while the claiming NGO marks the donation `completed` (`200`) and triggers a `donation_completed` notification for the donor.

---

### Part 3: Dashboard & Admin Oversight — Arsh (TC11–TC15)
- **File to open:** `server/tests/adminAndRoles.test.js`
- **Command to run (optional focused demo):**
  ```bash
  cd server
  npx jest tests/adminAndRoles.test.js --runInBand
  ```
- **Tests to explain & demonstrate:**
  - **TC11 (Donor API Restriction):** Shows `POST /api/donations` rejects `ngo` and `admin` roles (`403`) and permits `donor` (`201`).
  - **TC12 (NGO API Restriction):** Shows `/api/donations/my-requests` and `/claim` reject `donor` and `admin` roles (`403`) and permit `ngo` (`200`).
  - **TC13 (Admin User Oversight):** Shows `GET /api/admin/users` (and `?role=ngo`) returns registered accounts without exposing `password` fields.
  - **TC14 (Non-Admin Rejection):** Shows `donor` and `ngo` accounts receive `403 Forbidden` on `/api/admin/users`, `/api/admin/donations`, and `/api/admin/stats`.
  - **TC15 (Accurate Platform Statistics):** Shows `GET /api/admin/stats` returns exact totals across user roles (`donors`, `ngos`, `admins`) and donation statuses (`available`, `requested`, `completed`, `cancelled`).

---

## Closing Full Suite Verification

After individual explanations, run the complete suite one final time to show all **15/15** tests passing together:

```bash
cd server
npm test
```

Expected summary output:
- `Test Suites: 3 passed, 3 total`
- `Tests:       15 passed, 15 total`
