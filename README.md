# FoodBridge — Surplus Food Rescue Platform

FoodBridge connects food donors (restaurants, hotels, bakeries, grocers) with NGOs to rescue surplus food, coordinate pickups, track claimed request history, deliver lifecycle notifications, and provide read-only administrative oversight.

---



## Architecture Overview



The repository contains three coordinated layers (there is no root `package.json`; the backend and React subprojects manage their own dependencies):

1. **Main Frontend (`*.html`, `css/styles.css`, `js/*.js` — HTML5 / CSS3 / Vanilla JavaScript):**
   - Multi-page static application calling the backend REST API (`API_BASE_URL = "http://localhost:5000/api"` in [`js/auth.js`](js/auth.js), with the same default fallback in [`js/donations.js`](js/donations.js)).
   - Authentication state uses `sessionStorage` (`currentUser` and JWT `authToken`). [`js/auth.js`](js/auth.js) (`getCurrentUser()`, `getAuthToken()`, `isLoggedIn()`, `requireAuthSession()`) and the inline `<head>` guards on all seven protected pages (`available-donations.html`, `donation-details.html`, `donate-food.html`, `donor-dashboard.html`, `ngo-dashboard.html`, `my-requests.html`, `admin-dashboard.html`) require both a valid user object (`donor`, `ngo`, or `admin`) and a well-formed 3-segment JWT with a valid future numeric `exp` claim. Missing, malformed, or expired sessions clear `sessionStorage` and redirect to `login.html`; role mismatches redirect to `<role>-dashboard.html`.
   - `localStorage` (`foodbridge_donations`) is used strictly as an opt-in offline cache of previously fetched responses—never as silent sample fallback data. Sample donations are disabled by default and exposed only through explicit demo helpers (`getDemoSeedDonations()`, `seedDemoDonations()`, or `getDonations({ allowDemoSeed: true })`).
2. **Backend REST API (`server/` — Node.js / Express v5 / Mongoose / MongoDB):**
   - Modular Express server ([`server/server.js`](server/server.js)) with Mongoose models ([`User`](server/models/User.js), [`Donation`](server/models/Donation.js), [`Notification`](server/models/Notification.js)), `bcrypt` password hashing, and JWT Bearer verification (`protect`, `optionalProtect`, `authorizeRoles`).
3. **Shared React 18 + Vite 6 Frontend (`react-about/`):**
   - Extends the original About Us Vite subproject (`base: './'`) into a shared React layer powering **Login** (`login.html`), **Registration** (`register.html`), **Donor Dashboard** (`donor-dashboard.html`), **NGO Dashboard** (`ngo-dashboard.html`), **Available Donations** (`available-donations.html`), **My Requests** (`my-requests.html`), and **About Us** (`react-about/dist/index.html`) via built assets in `react-about/dist/assets/foodbridge-react.{js,css}`.
   - Uses React Context (`AuthContext`), `ProtectedRoute`, `AppLayout`, `DonationCard`, `StatusBadge`, `NotificationPanel`, `FeedbackState`, and `AuthFormLayout`, reusing [`js/auth.js`](js/auth.js) and [`js/donations.js`](js/donations.js) cleanly without duplicate business logic. **Landing Page** (`index.html`), **Donate Food** (`donate-food.html`), **Donation Details** (`donation-details.html`), and **Admin Dashboard** (`admin-dashboard.html`) remain Vanilla JS and interoperate seamlessly via `sessionStorage`, `localStorage`, and URL routes.

---

## Project Structure

```text
FoodBridge/
├── index.html                  # Public landing page, live "Available Now" feed, & About Us link
├── login.html                  # User sign-in (POST /api/auth/login)
├── register.html               # Public Donor/NGO registration (POST /api/auth/register)
├── available-donations.html    # Searchable/filterable live catalog (session-guarded)
├── donation-details.html       # Single listing view, NGO claim & status actions (session-guarded)
├── donate-food.html            # Donor listing creation form (POST /api/donations)
├── donor-dashboard.html        # Donor dashboard: own listings, status actions, notifications
├── ngo-dashboard.html          # NGO dashboard: active pickups count, feed, notifications
├── my-requests.html            # NGO claimed-request history & completion/cancellation actions
├── admin-dashboard.html        # Admin oversight console: stats, status filters, safe user directories
├── css/styles.css              # Shared application styles
├── js/
│   ├── app.js                  # Homepage live feed & explicit unavailable/retry/opt-in cache UI
│   ├── auth.js                 # API_BASE_URL, JWT/session validation, role guard & logout helpers
│   ├── dashboard.js            # Donor, NGO, and Admin dashboard controllers
│   ├── donations.js            # Shared live API client, normalization, & opt-in cache/demo helpers
│   ├── login.js                # Login form controller
│   ├── my-requests.js          # NGO request history controller
│   ├── notifications.js        # Donor/NGO dashboard notifications panel controller
│   └── register.js             # Registration form controller
├── react-about/                # Shared React 18 + Vite 6 layer (About Us, Login, Register, Dashboards, Catalog, My Requests)
│   ├── src/                    # App.jsx, context/, services/, utils/, pages/, components/
│   ├── dist/                   # Prebuilt production bundle (index.html & foodbridge-react.{js,css})
│   ├── package.json
│   └── vite.config.js
├── server/                     # Express + Mongoose backend API
│   ├── config/db.js            # MongoDB connection helper (connectDB)
│   ├── controllers/            # authController, donationController, adminController, notificationController
│   ├── middleware/             # authMiddleware (protect, optionalProtect, authorizeRoles)
│   ├── models/                 # User, Donation, Notification Mongoose schemas
│   ├── routes/                 # authRoutes, donationRoutes, adminRoutes, notificationRoutes
│   ├── tests/                  # 9 Jest + Supertest suites (50 tests) & isolated mockDb store
│   ├── .env.example            # Required & optional environment variable template
│   ├── jest.config.js
│   ├── package.json
│   └── server.js               # Express entry point, CORS allowlist, /api/health, 404, & error middleware
├── tests/                      # Maintained Node built-in frontend tests (5 suites / 31 tests)
│   ├── authGuards.test.js      # JWT/session & user.id guards, page guards, runtime redirects (7 tests)
│   ├── availableDonations.test.js # Catalog search & privacy-redacted card rendering (1 test)
│   ├── dashboard.test.js       # Offline read-only views, Retry, Not-tracked, goBackToFeed, LearnMore (8 tests)
│   ├── donations.test.js       # Shared donation API, cache privacy, & validation helpers (10 tests)
│   └── workflowFlows.test.js   # Notifications, My Requests, expiry/pre-token, donate form, login/register (5 tests)
└── docs/
    ├── TEST_CASES.md           # Rubric specification of the 15 core teammate cases (TC01–TC15)
    ├── DEMONSTRATION_GUIDE.md  # Step-by-step college demonstration & test walkthrough guide
    ├── VIVA_GUIDE.md           # Concise architecture & Q&A preparation guide for student viva
    └── PROJECT_PROGRESS.md     # Autonomous development progress, audit, and blocker log
```

---

## Key Workflows, Security & Privacy Behavior

- **Authentication & Role Registration:**
  - `POST /api/auth/register` accepts public registration only for `"donor"` and `"ngo"` roles (rejecting `"admin"` with HTTP `400`). Passwords are hashed with `bcrypt`.
  - `POST /api/auth/login` verifies credentials and returns a signed JWT (`id`, `role`, `exp`).
  - Admin accounts must be provisioned ahead of evaluation through your authorized environment rather than public signup.
- **Donation Lifecycle & Expiry Guard:**
  - `POST /api/donations` (`donor` only) creates an `"available"` listing tied to the verified JWT donor ID.
  - `POST /api/donations/:id/claim` (`ngo` only) atomically matches `{ _id: id, status: "available", expiry: { $gt: now } }`, returning `409` on expired or already claimed/completed/cancelled listings and `400` on invalid expiry values. [`donation-details.html`](donation-details.html) also disables the claim button for expired items.
  - `GET /api/donations/my-requests` (`ngo` only) returns listings claimed by the signed-in NGO.
  - `PATCH /api/donations/:id/status` permits only the donor owner, claiming NGO, or admin to transition to `"completed"` (from `"requested"`) or `"cancelled"` (from `"available"` or `"requested"`).
- **Privacy Redaction on Public & Unclaimed Endpoints:**
  - `GET /api/donations` and `GET /api/donations/:id` use `optionalProtect` and `serializeDonationForCaller()`. Unauthenticated callers, invalid-token callers, non-owner donors, and unrelated NGOs receive summary fields only—`pickupLocation`, `pickupInstructions`, `claimedBy`, `claimedByName`, `claimedAt`, `completedAt`, `cancelledAt`, and `donor` are omitted until the caller is the donor owner, the claiming NGO, or an admin.
  - Catalog search on [`available-donations.html`](available-donations.html) matches `title`, `category`, `pickupLocation`, and the displayed `donorName` fallback without exposing redacted pickup details.
- **Lifecycle Notifications & Admin Isolation:**
  - Claiming, completing, or cancelling a donation generates deduplicated notifications only for the non-acting relevant party (`donation_claimed`, `donation_completed`, `donation_cancelled`).
  - `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/read-all`, and `PATCH /api/notifications/:id/read` are strictly restricted to the authenticated caller's own recipient ID (including admin users).
  - `/api/admin/users`, `/api/admin/donations`, and `/api/admin/stats` require `protect` + `authorizeRoles("admin")` and return safe user fields only (never passwords or tokens).
- **Origin-Restricted CORS & Health Semantics:**
  - [`server/server.js`](server/server.js) enforces a non-credentialed `CORS_ORIGIN` allowlist (defaulting to `http://localhost` and `http://127.0.0.1` on ports `5500`, `5173`, and `4173`), permits `no-Origin` CLI/test requests, emits `Vary: Origin` for allowed origins, and omits `Access-Control-Allow-Origin` for disallowed origins without throwing `500` errors.
  - `GET /api/health` checks `mongoose.connection.readyState` directly: HTTP `200` (`status: "ok"`, `database: "connected"`) only when `readyState === 1`, otherwise HTTP `503` (`status: "degraded"`).

---

## Core Backend API Endpoints

- **Root & Health:** `GET /`, `GET /api/health`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`
- **Donations:** `GET /api/donations`, `GET /api/donations/my-requests`, `GET /api/donations/:id`, `POST /api/donations`, `POST /api/donations/:id/claim`, `PATCH /api/donations/:id/status`
- **Notifications:** `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`
- **Admin Oversight:** `GET /api/admin/users` (optional `?role=`), `GET /api/admin/donations` (optional `?status=`), `GET /api/admin/stats`

---

## Prerequisites, Installation & Configuration

### Prerequisites
- **Node.js** (with `npm`)
- **Python 3** (for serving the static frontend via `python -m http.server 5500`, or VS Code **Live Server** on port `5500`)
- **Isolated MongoDB target** (MongoDB Atlas demo database or local MongoDB instance) when running the live backend — note that no local `mongod`, Docker, or `mongodb-memory-server` is installed in this repository/machine by default.

### 1. Backend Installation & Environment (`server/`)
1. Install dependencies:
   ```bash
   cd server
   npm install
   ```
2. Create `server/.env` from [`server/.env.example`](server/.env.example) (never commit `server/.env` or expose secret values). Configure:
   - `PORT` — API port (frontend expects port `5000` for `http://localhost:5000/api`)
   - `MONGODB_URI` — Connection string targeting an **explicitly isolated demo/test database** (include an explicit demo database path before query parameters)
   - `JWT_SECRET` — Strong random signing secret for JWT authentication
   - `JWT_EXPIRES_IN` — Token lifetime (defaults to `24h` in [`authController.js`](server/controllers/authController.js) if omitted)
   - `CORS_ORIGIN` — Optional comma-separated allowed browser origins (defaults to `localhost` and `127.0.0.1` on ports `5500`, `5173`, `4173`)

### 2. React About Page Installation (`react-about/`)
```bash
cd react-about
npm install
```
*(A prebuilt bundle already exists in `react-about/dist/`; installation and rebuild are only needed if modifying React source files.)*

---

## Package Scripts, Build & Test Commands

### Backend Scripts ([`server/package.json`](server/package.json))
- `npm --prefix server start` (or `cd server && npm start`) → `node server.js` (connects via `connectDB()` and starts Express HTTP server)
- `npm --prefix server run dev` → `node --watch server.js`
- `npm --prefix server test` → `jest --runInBand`

### React About Scripts ([`react-about/package.json`](react-about/package.json))
- `npm --prefix react-about run dev` → `vite` (serves standalone About page on `http://localhost:5173`)
- `npm --prefix react-about run build` → `vite build` (rebuilds `react-about/dist/`)
- `npm --prefix react-about run preview` → `vite preview` (serves built bundle on port `4173`)

### Maintained Automated Test Commands (All Mocked Offline)

Both maintained test suites run strictly offline with zero database connections or Atlas writes:

1. **Backend Automated Suite — 9 Suites / 50 Tests (Jest + Supertest + [`mockDb.js`](server/tests/helpers/mockDb.js)):**
   ```bash
   npm --prefix server test
   ```
   - [`server/tests/auth.test.js`](server/tests/auth.test.js) (5 tests): registration, duplicate email `409`, login, wrong password `401`, JWT guard
   - [`server/tests/donations.test.js`](server/tests/donations.test.js) (5 tests): creation, NGO claim + notification, double-claim `409`, `my-requests`, completion
   - [`server/tests/adminAndRoles.test.js`](server/tests/adminAndRoles.test.js) (5 tests): donor/NGO/admin RBAC, safe user projection, stats
   - [`server/tests/health.test.js`](server/tests/health.test.js) (4 tests): `/api/health` connected (`200`), disconnected (`503`), connecting (`503`), disconnecting (`503`)
   - [`server/tests/notificationRoutes.test.js`](server/tests/notificationRoutes.test.js) (7 tests): auth rejection, strict user/admin scoping, ownership, `/read-all` route order, claim/complete/cancel triggers, deduplication, and notification failure isolation
   - [`server/tests/publicDonationPrivacy.test.js`](server/tests/publicDonationPrivacy.test.js) (9 tests): anonymous, malformed/expired/deleted-user/malformed-id tokens, `protect` non-ObjectId `401` guard, reassigned-role former-donor redaction, donor, unrelated-NGO, claiming-NGO, and admin field projections
   - [`server/tests/claimExpiry.test.js`](server/tests/claimExpiry.test.js) (5 tests): future expiry (`200`), expired (`409`), missing/invalid expiry (`400`), concurrent/404/non-available (`409`)
   - [`server/tests/cors.test.js`](server/tests/cors.test.js) (5 tests): default origins, `Vary: Origin`, blocked/`null` origin handling, `no-Origin`, preflight, `CORS_ORIGIN` override
   - [`server/tests/backendHardening.test.js`](server/tests/backendHardening.test.js) (5 tests): live DB role re-checks (`createDonation`, `getMyRequests`), whitespace password rejection, validation/status transition boundaries, JSON `404` & malformed JSON `400`
   - **Isolation:** [`server/tests/setupEnv.js`](server/tests/setupEnv.js) deletes `MONGODB_URI` and [`server/tests/setup.js`](server/tests/setup.js) blocks `mongoose.connect`.

2. **Frontend Automated Suites — 6 Suites / 38 Tests (Node built-in `node:test` + `node:vm` + `esbuild` React harness; no root `package.json`):**
   ```bash
   node --test tests/authGuards.test.js tests/availableDonations.test.js tests/dashboard.test.js tests/donations.test.js tests/workflowFlows.test.js tests/reactMigration.test.js
   ```
   - [`tests/authGuards.test.js`](tests/authGuards.test.js) (7 tests): [`js/auth.js`](js/auth.js) token/`user.id`/role matching, malformed/expired JWT rejection, `login.js`/`register.js` guards, all 7 inline HTML `<head>` guards, and runtime [`dashboard.js`](js/dashboard.js) (including `adminDashboardBody` redirect)/[`my-requests.js`](js/my-requests.js) guards
   - [`tests/availableDonations.test.js`](tests/availableDonations.test.js) (1 test): React [`AvailableDonationsPage.jsx`](react-about/src/pages/AvailableDonationsPage.jsx) catalog search (`donorName` fallback without pickup leaks), category filtering, expiry sorting, error retry, and offline cache
   - [`tests/dashboard.test.js`](tests/dashboard.test.js) (9 tests): [`js/app.js`](js/app.js) checks, React & legacy donor `"Not tracked"` metric, `admin-dashboard.html` error Retry action, `goBackToFeed()` admin routing, read-only offline cache views, and [`LearnMore.jsx`](react-about/src/components/LearnMore.jsx) copy
   - [`tests/donations.test.js`](tests/donations.test.js) (10 tests): normalization, no automatic `SEED_DONATIONS` injection, explicit demo helpers, live/error/`404` cache eviction, storage error resilience, cross-session cache privacy across logout/tab-close/user-switch, and mutation validation
   - [`tests/reactMigration.test.js`](tests/reactMigration.test.js) (6 tests): React `ProtectedRoute`, `LoginPage`, `RegisterPage`, `DonorDashboardPage`, `NgoDashboardPage`, `NotificationPanel`, `MyRequestsPage`, offline read-only cache, and `AboutPage` shared navigation
   - [`tests/workflowFlows.test.js`](tests/workflowFlows.test.js) (5 tests): [`js/notifications.js`](js/notifications.js), [`js/my-requests.js`](js/my-requests.js), [`donation-details.html`](donation-details.html) expired UI & pre-token claim guard, [`donate-food.html`](donate-food.html) date/field validation & submit, and [`login.js`](js/login.js)/[`register.js`](js/register.js) form submits

---

## Startup & Shutdown Order (For Live Demonstration)

See [`docs/DEMONSTRATION_GUIDE.md`](docs/DEMONSTRATION_GUIDE.md) for the complete walkthrough script.

### Startup Order
1. **Confirm database target isolation first:** Verify `server/.env` points `MONGODB_URI` to an isolated demo database before running `npm start` (note: [`connectDB`](server/config/db.js) uses Mongoose default `autoIndex: true` / `autoCreate: true`, so connection startup may create collections/indexes).
2. **Start the Express API (Terminal 1):**
   ```bash
   cd server
   npm start
   ```
   Verify `/api/health` returns HTTP `200` with `"database": "connected"`.
3. **Start the static frontend server (Terminal 2, repository root):**
   ```bash
   python -m http.server 5500
   ```
   Open `http://localhost:5500/index.html` in the browser.

### Shutdown Order
1. Stop the static frontend server (`Ctrl+C` in Terminal 2, freeing port `5500`).
2. Stop the Express backend (`Ctrl+C` in Terminal 1, freeing port `5000`).

---

## Troubleshooting & Current Verification Scope

### Common Troubleshooting
- **Localhost proxy timeout / `HTTP 403` on port `5000` in CLI tools:** If shell `HTTP_PROXY` / `HTTPS_PROXY` variables are set without `NO_PROXY`, CLI tools route `http://localhost:5000/api/health` through the proxy (resulting in timeouts or proxy `HTTP 403` `"Port 5000 not allowed for HTTP"`). Bypass the proxy for local checks:
  ```bash
  curl --noproxy "*" http://127.0.0.1:5000/api/health
  ```
- **API offline / unreachable banner on live pages:** Pages intentionally display an explicit error + **Retry** state rather than substituting sample data. Confirm the backend is running on port `5000` and CORS allows your frontend origin (`localhost:5500` or `127.0.0.1:5500`).
- **Expired listings cannot be claimed:** Listings whose `expiry` is in the past disable `#confirmRequestBtn` in [`donation-details.html`](donation-details.html) and return HTTP `409` from `/api/donations/:id/claim`. Post a fresh listing with a future expiry timestamp during live donor testing.
- **No automatic sample cards / non-tracked impact stats:** `ngo-dashboard.html` displays `"Not tracked"` for Meals Received, People Served, CO2 Saved, and Monthly Impact (`Active Pickups` reflects live claimed `"requested"` items), and `donor-dashboard.html` displays `"Not tracked"` for Meals Provided (Impact Tracking Planned) because meal/CO2 metrics are not stored in the schema.
- **Windows Vite build line endings:** Running `npm --prefix react-about run build` on Windows updates `vite` output line endings inside `react-about/dist/index.html`; avoid committing formatting-only `dist/` noise unless `react-about/src/` changed.

### Honest Verification Scope
- **Verified offline (mocked/in-memory only):** Backend Jest suite (`9` suites / `50` tests via `mockDb`) and frontend Node built-in `node:test` suite (`5` suites / `31` tests via mocked DOM/storage/`fetch`).
- **Verified live against isolated `foodbridge_demo` Atlas database:** Express startup (`GET /api/health` returning `200 OK` with `"database": "connected"`), static frontend (`http://localhost:5500`), React About page, full 12-step Donor → NGO → Admin browser E2E workflow (registration, login, create/cancel donation, redacted browse/search by donor name, pre-claim privacy vs. post-claim unlock, completion, donor notifications, and admin dashboard/detail navigation), unauthenticated API redaction check, and expired-claim `409` rejection.
- **Database safety note:** Live startup uses `server/.env` targeting the isolated `foodbridge_demo` database (verified via `MONGODB_URI`), and on Windows machines with a system HTTP proxy, local Express/curl requests require `NO_PROXY=localhost,127.0.0.1` in the process environment. Do not run live startup against an unverified or shared database.

---

## Documentation References
- [`docs/DEMONSTRATION_GUIDE.md`](docs/DEMONSTRATION_GUIDE.md) — College demonstration walkthrough & team rubric demo script
- [`docs/TEST_CASES.md`](docs/TEST_CASES.md) — Specification for the 15 core rubric test cases (`TC01`–`TC15`)
- [`docs/VIVA_GUIDE.md`](docs/VIVA_GUIDE.md) — Technical architecture explanations and likely student viva questions
- [`docs/PROJECT_PROGRESS.md`](docs/PROJECT_PROGRESS.md) — Audit log, test matrix, and live-DB readiness blockers
