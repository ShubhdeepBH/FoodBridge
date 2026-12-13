# FoodBridge — Autonomous Development Progress Log

**Branch:** `main` (`ahead 6` of `origin/main` before final local commits; backup branch `backup/pre-desktop-2026-12-12` and tag `foodbridge-stable-2026-12-12` at `33e9d9c` preserved untouched)
**Architecture:** Vanilla HTML/CSS/JS Frontend + Node.js/Express 5/Mongoose/MongoDB Backend + Independent React 18/Vite 6 About Us Module (`react-about/`)

---

## Completed Safe Phases (Offline / Mocked Verification)

- [x] **Baseline & Audit:** Inspected all HTML pages, JS controllers, Express routes/controllers/models/middleware, React About Us, and tests.
- [x] **Backend Hardening & Bug Fixes:**
  - Enforced live DB `user.role === "donor"` check in `createDonation()` and `ngoUser.role === "ngo"` check in `getMyRequests()` (`server/controllers/donationController.js`).
  - Rejected whitespace-only passwords in `registerUser()` (`server/controllers/authController.js`), matching `loginUser()`.
  - Added graceful `SIGINT`/`SIGTERM` shutdown (`shutdownServer`) closing HTTP listener and Mongoose connection (`server/server.js`).
  - Added `server/tests/backendHardening.test.js` (`5` tests) covering stale-JWT DB role checks, validation errors, `PATCH /status` transitions/conflicts, JSON `404`, and malformed JSON `400`.
- [x] **Frontend Completion & Security Hardening:**
  - Enforced non-empty string `user.id` / `user._id` in `getCurrentUser()` (`js/auth.js`), `login.js`, and all `7` protected inline HTML `<head>` guards (`donor-dashboard.html`, `ngo-dashboard.html`, `admin-dashboard.html`, `donate-food.html`, `my-requests.html`, `available-donations.html`, `donation-details.html`).
  - Fixed `donate-food.html` invalid expiry (`Number.isNaN(selectedDate.getTime())`), preserved raw password characters in `js/login.js` + email `checkValidity()`, removed misleading `"Assessment 1"` / `"OAuth ... MERN phase"` alert stubs in `login.html`, replaced `"Verified NGOs claim donations instantly."` in `index.html`, and added pre-token validation in `donation-details.html` `handleConfirmRequest()`.
  - Added `tests/workflowFlows.test.js` (`5` tests) covering `js/notifications.js`, `js/my-requests.js`, `donation-details.html` expiry/token guards, `donate-food.html` form validation/submit, and `js/login.js`/`js/register.js`.
- [x] **Independent Read-Only Audits:** Two parallel `research` subagents reviewed backend and frontend changes independently; verified findings were fixed and re-tested.
- [x] **Documentation & Viva Guide:** Created [`docs/VIVA_GUIDE.md`](VIVA_GUIDE.md), updated [`README.md`](../README.md) and [`docs/DEMONSTRATION_GUIDE.md`](DEMONSTRATION_GUIDE.md) to match `9` backend suites / `50` tests and `5` frontend suites / `31` tests (`81` total automated tests).

---

## Verified Automated Test Results (Offline / Mocked)
- **Backend Jest + Supertest (`npm --prefix server test`):** `9` suites passed / `9` total, **`50` tests passed / `50` total** (`0` failed, `0` skipped; isolated `setupEnv.js` + `setup.js` + `mockDb.js`).
- **Frontend Node built-in (`node --test tests/authGuards.test.js tests/availableDonations.test.js tests/dashboard.test.js tests/donations.test.js tests/workflowFlows.test.js`):** `5` suites passed / `5` total, **`31` tests passed / `31` total** (`0` failed, `0` skipped; mocked `vm`/DOM/`fetch`/storage).

---

## Explicitly BLOCKED Work Requiring Owner Action / Approval
- **Live Integration Testing (`Phase 6`) — BLOCKED:**
  1. `server/.env` configures a non-placeholder Atlas `mongodb+srv://` URI **without an explicit isolated database path** (`URI_HAS_EXPLICIT_DB_PATH=no`), and `connectDB()` runs Mongoose `autoCreate: true` / `autoIndex: true`. Per mandatory database-safety rules, Express was **not** started and zero database writes were performed.
  2. Windows `HTTP_PROXY` / `HTTPS_PROXY` intercepts `localhost:5000` when `NO_PROXY` is unset (returns `403` / timeouts unless bypassed).
  3. **Required before live E2E:** Owner configures `MONGODB_URI` in `server/.env` with an explicit isolated demo database name (e.g., `/foodbridge_demo`), sets `NO_PROXY=localhost,127.0.0.1` + browser proxy bypass, pre-provisions an admin account privately, and gives explicit approval to start Express and perform live demo writes.
- **GitHub Remote Push:** Blocked by mandatory push-approval rule (and earlier Windows `SEC_E_UNTRUSTED_ROOT` TLS issue on `origin`).
