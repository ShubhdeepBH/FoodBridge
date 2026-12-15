# FoodBridge — Viva Preparation & Technical Explanation Guide

This guide equips any team member to explain FoodBridge's architecture, design choices, security mechanisms, lifecycle flows, and testing setup concisely during a B.Tech backend engineering viva.

---

## 1. Architecture Choice (Hybrid Vanilla + Shared React + REST API)

FoodBridge uses a pragmatic **hybrid modular architecture**, retaining static/edge-heavy pages in Vanilla JS while running stateful interactive views in React 18:

1. **Vanilla HTML5/CSS3/JS Pages (`index.html`, `donate-food.html`, `donation-details.html`, `admin-dashboard.html`):**
   - Lightweight static/form/detail/admin views using the browser `Fetch API` (`http://localhost:5000/api`) with `sessionStorage` (`currentUser`, `authToken`) and opt-in `localStorage` offline caching.
2. **Backend API (`server/` — Node.js, Express 5, Mongoose 9, MongoDB):**
   - Clean MVC/router separation: `routes/` → `middleware/` → `controllers/` → `models/`.
3. **Shared React 18 + Vite 6 Layer (`react-about/`):**
   - Powers **About Us**, **Login**, **Registration**, **Donor Dashboard**, **NGO Dashboard**, **Available Donations**, and **My Requests** via shared Context (`AuthContext`), `ProtectedRoute`, `AppLayout`, `DonationCard`, `StatusBadge`, `NotificationPanel`, and `FeedbackState`, reusing [`js/auth.js`](../js/auth.js) and [`js/donations.js`](../js/donations.js).

---

## 2. How Frontend & Backend Communicate

- Every data page fetches JSON from `API_BASE_URL` (`http://localhost:5000/api`) over CORS (`CORS_ORIGIN` allowlist permitting `localhost`/`127.0.0.1` ports `5500`, `5173`, `4173`, `credentials: false`).
- Protected endpoints expect `Authorization: Bearer <jwt>` in request headers rather than cookies, avoiding cookie-based CSRF risks.
- Live pages never invent fake sample data when the API fails: `fetchLiveDonations()` and `fetchLiveDonationById()` return explicit `{ ok: false, status, message, hasCache, cachedDonations }`, showing a **Retry** UI and an explicit, read-only **Offline Cache** option only when safe cached items exist.

---

## 3. Authentication (`bcrypt` + JWT + Client Guards)

- **Registration (`POST /api/auth/register`):** Validates name, email regex, password (`6`–`72` bytes for `bcrypt`), trims/lowercases email, hashes password with `bcrypt.genSalt(10)` + `bcrypt.hash(...)`, and returns the safe user without `password`. Public signup rejects `"admin"` with HTTP `400`.
- **Login (`POST /api/auth/login`):** Looks up user by normalized email, compares password with `bcrypt.compare()`, signs a JWT containing `{ id, role }` with `JWT_SECRET` and `JWT_EXPIRES_IN` (`24h` default), and returns `{ token, user }` (without password hash). Incorrect email or password both return the same generic HTTP `401` (`"Invalid email or password"`) to prevent email enumeration.
- **Backend Verification (`server/middleware/authMiddleware.js`):**
  - `protect` verifies `Bearer <token>`, signature, expiration, valid role (`donor|ngo|admin`), and `mongoose.isObjectIdOrHexString(decoded.id)` (rejecting malformed IDs with `401` before database queries run).
  - `optionalProtect` checks Bearer tokens on public `GET /api/donations` routes without rejecting unauthenticated guests (`req.user = null` on missing/expired/invalid tokens).
- **Frontend Guards (`js/auth.js` + inline `<head>` guards):** Enforce presence of both a valid `currentUser` (`id` + allowed `role`) and a 3-segment JWT with a valid future numeric `exp` claim before loading protected dashboards, clearing stale sessions and redirecting to `login.html` or `<role>-dashboard.html`.

---

## 4. MongoDB, Mongoose & Environment Safety

- Mongoose defines schemas (`User`, `Donation`, `Notification`) with field validations, enums (`category`, `status`, `role`), unique constraints (`User.email`, `Notification.dedupeKey`), and `timestamps: true`.
- `server/config/db.js` connects using `process.env.MONGODB_URI` (never hardcoded or logged). On startup, Express awaits `connectDB()` before calling `app.listen(PORT)`, and `GET /api/health` checks live `mongoose.connection.readyState === 1` (`200 ok` vs `503 degraded`).

---

## 5. Donation Lifecycle & Atomic Concurrency Prevention

A donation progresses cleanly through four states:
1. **`available`** — Created by an authenticated **Donor** (`POST /api/donations`); `donor`, `donorName`, and `status: "available"` are forced server-side from the database user record (never trusted from `req.body`).
2. **`requested`** — Claimed by an **NGO** (`POST /api/donations/:id/claim`) using a **single atomic database update**:
   ```js
   Donation.findOneAndUpdate(
     { _id: id, status: "available", expiry: { $gt: now } },
     { $set: { status: "requested", claimedBy: ngoUser._id, claimedByName: ngoUser.name, claimedAt: now } },
     { new: true, runValidators: true }
   )
   ```
   - **Why atomic?** If two NGOs click Claim simultaneously, MongoDB executes document updates atomically: only the first request matches `{ status: "available", expiry: { $gt: now } }`; the second receives `null`, inspects the document, and returns HTTP `409 Conflict` (`"already requested"` or `"expired"`).
3. **`completed`** / **`cancelled`** — Updated via atomic `PATCH /api/donations/:id/status` matching `{ _id: id, status: donation.status }`. Only `"requested"` items can become `"completed"`, only `"available"` or `"requested"` items can become `"cancelled"`, and completed/cancelled items are terminal.

---

## 6. Privacy & Role-Based Access Control (RBAC)

- **Endpoint RBAC:** Donor-only creation (`POST /api/donations`), NGO-only claiming/history (`POST /:id/claim`, `GET /my-requests`), Admin-only `/api/admin/*` (`protect` + `authorizeRoles("admin")` + `verifyAdminAccount()`), and Owner-only `/api/notifications/*` (even admins cannot view or mark another user's notifications).
- **Donation Field Redaction (`serializeDonationForCaller`):** Public `GET /api/donations` and `GET /api/donations/:id` call `resolveVerifiedCaller()` against MongoDB and expose `pickupLocation`, `pickupInstructions`, `donor`, `claimedBy*`, `completedAt`, and `cancelledAt` **only** to `admin`, the `"donor"` owner, or the claiming `"ngo"`. Guests and unrelated NGOs receive summary cards only until claimed.
- **Offline Cache Privacy:** Shared `localStorage["foodbridge_donations"]` stores redacted public summaries only (never pickup addresses or instructions), while `sessionStorage["foodbridge_session_donations"]` scopes dashboard ownership cache to the active signed-in `ownerId` and `logoutUser()` clears both caches.

---

## 7. Notifications & Error Handling

- **Automatic Notifications (`notificationController.js`):** Claiming notifies the donor (`donation_claimed`); completing or cancelling notifies the non-acting relevant party (`donation_completed`, `donation_cancelled`).
- **Deduplication & Fault Isolation:** A unique sparse `dedupeKey` (`${recipient}_${donation}_${type}`) prevents duplicate notifications (`E11000` ignored safely), and notification creation runs inside `try/catch` / `Promise.allSettled` after the donation update succeeds so notification failure never falsely fails a donation action.
- **Unified JSON Error Handling (`server/server.js`):** Includes malformed JSON (`400`), unmatched route JSON (`404`), Mongoose validation/cast (`400`), auth/RBAC (`401`/`403`), claim/status conflicts (`409`), and sanitized `500` responses without leaking stack traces or `.env` secrets.

---

## 8. Likely Viva Questions & Crisp Answers

1. **Q: How do you prevent two NGOs from claiming the same donation?**
   *A:* `claimDonation` performs a conditional atomic `Donation.findOneAndUpdate({ _id: id, status: "available", expiry: { $gt: now } }, ...)`. Because MongoDB updates a single matching document atomically, only one request succeeds (`200`) and any concurrent request gets `null` and returns `409 Conflict`.
2. **Q: Why doesn't the public donation feed show the donor's pickup address?**
   *A:* To protect donor privacy and prevent uncoordinated pickups, `GET /api/donations` and `GET /api/donations/:id` pass every record through `serializeDonationForCaller()`, stripping `pickupLocation`, `pickupInstructions`, and claimant fields unless the verified caller is an admin, the donor owner (`role === "donor"`), or the NGO that claimed that specific donation.
3. **Q: Why did you hash passwords with `bcrypt` instead of encrypting them?**
   *A:* Passwords never need to be decrypted; `bcrypt` applies salted one-way adaptive hashing (`10` salt rounds), protecting stored user credentials even if database dumps were exposed.
4. **Q: How do your automated tests avoid corrupting MongoDB Atlas?**
   *A:* `server/tests/setupEnv.js` sets `NODE_ENV=test` and deletes `MONGODB_URI`, while `server/tests/setup.js` overrides `mongoose.connect()` to throw an error and routes all model queries through an isolated in-memory store (`helpers/mockDb.js`) reset before and after every test. Frontend `node:test` suites similarly execute scripts inside isolated `node:vm` contexts with mocked `fetch` and Web Storage.
5. **Q: Why are impact metrics marked `"Not tracked"` on the NGO and Donor dashboards?**
   *A:* The Mongoose `Donation` schema stores `quantity` as free-form text (e.g., `"15 Boxes"`, `"10 kg"`) rather than standardized weights/servings. Showing `"Not tracked"` ensures academic integrity instead of hardcoding or fabricating impact numbers.
