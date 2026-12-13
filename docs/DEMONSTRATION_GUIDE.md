# FoodBridge — College Demonstration & Testing Guide

This guide provides both:
1. A **live browser demonstration script** across all FoodBridge user roles and privacy/UI controls, and
2. The **15 core automated Jest + Supertest API test walkthrough (`TC01`–`TC15`)** aligned with [`docs/TEST_CASES.md`](TEST_CASES.md).

> **Important Verification & Database Caveat:**
> Automated checks (`9` backend Jest suites / `50` tests with `mockDb` and `5` frontend Node built-in `node:test` suites / `31` tests) plus an earlier browser check ran **only against mocked/in-memory APIs** (alongside read-only static checks and a standalone read-only Atlas `MongoClient` ping with no Express startup or schema writes). **Full browser-to-backend workflows have not been manually verified against Express/MongoDB; actual live Express startup, runtime `/api/health` checks, Mongo-backed browser workflows, and end-to-end CRUD remain unverified until an isolated demo database is established.** On startup, [`connectDB()`](../server/config/db.js) uses Mongoose defaults (`autoCreate: true`, `autoIndex: true`), which can create collections and schema indexes on connection, and the currently configured Atlas `MONGODB_URI` does not specify an explicit isolated database path. **Do not start the live backend or proceed to database writes until a dedicated, explicitly isolated demo database is confirmed.**

---

## 1. Pre-Demo Environment & Account Setup

### Safe Database Prerequisite
1. Ensure [`server/package.json`](../server/package.json) dependencies are installed (`cd server && npm install`).
2. Inspect your local `server/.env` settings privately (based on [`server/.env.example`](../server/.env.example)) and confirm `MONGODB_URI` targets a **dedicated, explicitly isolated demo/test database** (with an explicit database name path and confirmed non-production cluster isolation) before starting the backend or performing any writes. On connection, [`connectDB()`](../server/config/db.js) uses Mongoose default `autoIndex: true` and `autoCreate: true`, which may create missing collections and schema indexes (`User`, `Donation`, `Notification`) automatically. **Do not proceed to backend startup or database writes until this isolated demo database is confirmed.**
3. Ensure `JWT_SECRET`, `JWT_EXPIRES_IN`, and `PORT` (default `5000`) are configured. Keep `CORS_ORIGIN` unset (or set to your exact demo origins) so `http://localhost:5500` and `http://127.0.0.1:5500` are permitted.

### Demo Account Provisioning (Without Hardcoded Passwords)
- **Donor & NGO Accounts:** Either register fresh Donor and NGO accounts live during the demonstration via `register.html` (`POST /api/auth/register`), or prepare Donor and NGO accounts beforehand in the target demo database. Keep demo passwords in the presenter's private notes—never commit or display credentials in project files.
- **Admin Account:** Public signup (`register.html` / `POST /api/auth/register`) rejects `"admin"` registration (`400`). For the Admin Console demonstration (`admin-dashboard.html`), obtain credentials privately from your authorized project/instructor environment for a pre-provisioned `"admin"` account in the demo database.

---

## 2. Launch Sequence & Health Check

### Step A — Start the Backend API (Terminal 1)
```bash
cd server
npm start
```
Only after a dedicated isolated demo database is confirmed and the server starts, verify `/api/health` responds with HTTP `200` and `"database": "connected"` (unverified live against Atlas until run):
```bash
curl --noproxy "*" http://127.0.0.1:5000/api/health
```
*(Use `--noproxy "*"` or `NO_PROXY` so local shell proxy settings do not intercept loopback traffic.)*

### Step B — Start the Static Frontend (Terminal 2, Repository Root)
```bash
python -m http.server 5500
```
Open `http://localhost:5500/index.html` in Chrome or Edge.

### Optional — Standalone React Dev Server (`react-about/`)
`index.html` already links to the prebuilt [`react-about/dist/index.html`](../react-about/dist/index.html). To demonstrate Vite development mode separately (optional):
```bash
cd react-about
npm run dev
```
*(Serves `http://localhost:5173`; clicking `Home` returns to `http://localhost:5500/index.html`.)*

### Localhost Proxy Troubleshooting
If local browser or API requests to `http://localhost:5000/api/health` or `http://127.0.0.1:5000` are intercepted (returning proxy errors or timing out when `HTTP_PROXY` / `HTTPS_PROXY` are set without `NO_PROXY`):
- **Shell / CLI requests:** Configure `NO_PROXY` and `no_proxy` in your shell to bypass `localhost` and `127.0.0.1`, or pass `--noproxy "*"` when invoking `curl`.
- **Browser requests:** Ensure `localhost` and `127.0.0.1` are included in your system/browser proxy bypass settings so frontend pages (`localhost:5500`) and API calls (`localhost:5000`) connect directly via loopback without routing through the HTTP proxy.

---

## 3. Role-by-Role Live Browser Demonstration Script

### Part A — Public Landing Page, Privacy & React About Us
1. Open `http://localhost:5500/index.html`:
   - Confirm `"Available Now"` loads live cards (`GET /api/donations`) without displaying donor pickup addresses or instructions.
2. Click **About Us** in the header/footer (`react-about/dist/index.html`):
   - Show the heading `"Reducing Food Waste, Feeding Communities."`.
   - Click **Learn More** to expand the 3-step rescue flow, click **Show Less** to collapse, and click **Home** to return to `index.html`.
3. Visit `http://localhost:5500/available-donations.html` while signed out:
   - Show that the inline JWT `<head>` guard redirects immediately to `login.html`.

### Part B — Donor Flow (`login.html` / `register.html` → `donor-dashboard.html` → `donate-food.html`)
1. Register or sign in with your **Donor** demo account via `login.html` → redirects to `donor-dashboard.html`.
2. **Role restriction check:** Attempt to open `http://localhost:5500/admin-dashboard.html` or `http://localhost:5500/my-requests.html` while signed in as Donor → confirm role guards redirect back to `donor-dashboard.html`.
3. Open **Donate Food** (`donate-food.html`) and post a surplus listing with a **future expiry date/time**, title, category, quantity, description, pickup location, and pickup instructions.
4. Confirm redirect back to `donor-dashboard.html`, verify the new listing appears in **Active Donations**, and note the updated listing/impact counts.
5. Click **Logout** (`index.html`).

### Part C — NGO Browse, Catalog Search, Privacy-Before-Claim, Claim & Complete
1. Sign in via `login.html` (select **I am an NGO**) with your **NGO** demo account → opens `ngo-dashboard.html`.
   - Point out that **Meals Received**, **People Served**, **CO2 Saved**, and **Monthly Impact** intentionally display `"Not tracked"` rather than fabricated metrics, while **Active Pickups** counts claimed `"requested"` listings.
2. Open **Browse Listings** (`available-donations.html`):
   - Search by food title or the displayed **donor name** to show catalog filtering works even while `pickupLocation` is redacted.
3. *(If an expired listing exists)* Open it on `donation-details.html?id=<id>` and show the claim button is disabled (`"Expired — Cannot Claim"`).
4. Open the newly created active listing on `donation-details.html?id=<id>`:
   - **Privacy before claim:** Point out `Pickup Location` shows `"Exact pickup address shared after claim"` and `Pickup Instructions` are withheld.
   - Click **Confirm Request** (`POST /api/donations/:id/claim`) → verify status changes to `Requested` and the donor's pickup location and instructions unlock immediately.
5. Open **My Requests** (`my-requests.html`):
   - Confirm the claimed item appears under `Requested`, then click **Mark Completed** (`PATCH /api/donations/:id/status`) and verify its badge updates to `Completed` (or demonstrate **Cancel** on another claimed item).
6. Click **Logout**.

### Part D — Donor Lifecycle Notifications
1. Sign back in as the **Donor** (`donor-dashboard.html`).
2. Inspect the **Notifications** panel: confirm unread notifications appear for the NGO claim (`donation_claimed`) and completion (`donation_completed`), click **Mark Read** or **Mark All Read**, and verify the unread counter updates to `0`.
3. Click **Logout**.

### Part E — Admin Oversight (`admin-dashboard.html`)
1. Sign in via `login.html` using the pre-provisioned **Admin** account → opens `admin-dashboard.html`.
2. Show the 8 platform metrics (**Total Users**, **Donors**, **NGOs**, **Total Donations**, **Available**, **Requested**, **Completed**, **Cancelled**).
3. Click the **Completed** filter pill to filter the **Platform Donations** table.
4. Inspect **Registered Donors** and **Registered NGOs** directories and point out that only safe fields are returned (zero passwords or JWTs).
5. Click **Logout**.

---

## 4. Post-Demo Cleanup

1. Ensure any active browser user clicks **Logout** so `sessionStorage` (`currentUser`, `authToken`) is cleared.
2. In **Terminal 2** (static frontend on port `5500`), press `Ctrl+C` to stop `python -m http.server 5500`.
3. In **Terminal 1** (backend API on port `5000`), press `Ctrl+C` to stop `node server.js`.
4. *(If Vite dev server on `5173` was started)* Press `Ctrl+C` in its terminal to stop it.

---

## 5. Automated Test Walkthrough (Mocked Offline Suites)

### Full Repository Test Commands
Run from the repository root (`FoodBridge/`)—both suites run offline against mocked persistence/DOM/`fetch` and never connect to MongoDB Atlas (note: there is no root `package.json` or root `npm test` script):

```bash
# Backend Jest + Supertest suite (9 suites / 50 tests)
npm --prefix server test

# Frontend Node built-in (node:test) suite (5 suites / 31 tests: authGuards 7, availableDonations 1, dashboard 8, donations 10, workflowFlows 5)
node --test tests/authGuards.test.js tests/availableDonations.test.js tests/dashboard.test.js tests/donations.test.js tests/workflowFlows.test.js
```

Beyond the `15` core rubric tests (`TC01`–`TC15`, `5` each in `auth.test.js`, `donations.test.js`, and `adminAndRoles.test.js`), the full `9`-suite / `50`-test backend run includes [`health.test.js`](../server/tests/health.test.js) (`4`), [`notificationRoutes.test.js`](../server/tests/notificationRoutes.test.js) (`7`), [`publicDonationPrivacy.test.js`](../server/tests/publicDonationPrivacy.test.js) (`9`), [`claimExpiry.test.js`](../server/tests/claimExpiry.test.js) (`5`), [`cors.test.js`](../server/tests/cors.test.js) (`5`), and [`backendHardening.test.js`](../server/tests/backendHardening.test.js) (`5`). For viva Q&A preparation, see [`docs/VIVA_GUIDE.md`](VIVA_GUIDE.md).

*(Why the backend mock setup is safe: [`server/tests/setupEnv.js`](../server/tests/setupEnv.js) deletes `MONGODB_URI` and [`server/tests/setup.js`](../server/tests/setup.js) blocks `mongoose.connect`, routing operations through [`server/tests/helpers/mockDb.js`](../server/tests/helpers/mockDb.js) while running real Express routes, JWT guards, `bcrypt` hashing, and Mongoose validations. Live MongoDB/Atlas and real-DB browser end-to-end workflows remain unverified independently.)*

### Rubric Sequence — 15 Core Tests (`TC01`–`TC15`, Split 5 / 5 / 5)

Run individual teammate rubric suites inside `server/`:

#### Part 1: Authentication — Shubhdeep (`TC01`–`TC05`)
- **File:** [`server/tests/auth.test.js`](../server/tests/auth.test.js)
- **Command:** `cd server && npx jest tests/auth.test.js --runInBand`
- **Cases:**
  - **TC01:** `POST /api/auth/register` normalizes email, hashes password with `bcrypt`, returns `201`, omits `password`.
  - **TC02:** Duplicate email registration returns `409 Conflict`.
  - **TC03:** Valid login returns `200`, signed JWT `{ id, role }`, and safe user object.
  - **TC04:** Incorrect password returns `401` without leaking user existence or issuing a token.
  - **TC05:** Protected donation and admin routes reject missing/malformed `Bearer` tokens with `401`.

#### Part 2: Donation Workflows — Akhil (`TC06`–`TC10`)
- **File:** [`server/tests/donations.test.js`](../server/tests/donations.test.js)
- **Command:** `cd server && npx jest tests/donations.test.js --runInBand`
- **Cases:**
  - **TC06:** `POST /api/donations` enforces `status: "available"` and derives `donor`/`donorName` from verified JWT.
  - **TC07:** `POST /api/donations/:id/claim` transitions to `"requested"`, records `claimedBy`/`claimedAt`, and notifies the donor (`donation_claimed`).
  - **TC08:** Second NGO claim receives `409 Conflict` via atomic conditional update.
  - **TC09:** `GET /api/donations/my-requests` returns only donations claimed by the caller NGO.
  - **TC10:** Unrelated NGO gets `403`, while claiming NGO marks donation `"completed"` (`200`) and notifies donor (`donation_completed`).

#### Part 3: Dashboard & Admin Oversight — Arsh (`TC11`–`TC15`)
- **File:** [`server/tests/adminAndRoles.test.js`](../server/tests/adminAndRoles.test.js)
- **Command:** `cd server && npx jest tests/adminAndRoles.test.js --runInBand`
- **Cases:**
  - **TC11:** `POST /api/donations` rejects `ngo`/`admin` (`403`) and permits `donor` (`201`).
  - **TC12:** `/api/donations/my-requests` and `/claim` reject `donor`/`admin` (`403`) and permit `ngo` (`200`).
  - **TC13:** `GET /api/admin/users` (and `?role=ngo`) returns registered accounts without `password` fields.
  - **TC14:** Non-admin accounts receive `403 Forbidden` on `/api/admin/*`.
  - **TC15:** `GET /api/admin/stats` returns exact user-role and donation-status totals.
