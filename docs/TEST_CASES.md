# FoodBridge — Software Testing Document (`TEST_CASES.md`)

## Test Suite Overview

The FoodBridge Express backend uses **Jest** (`^30.5.2`) and **Supertest** (`^7.3.2`) to test authentication, donation workflows, role-based access control (RBAC), and admin oversight against an isolated in-memory Mongoose store ([`server/tests/helpers/mockDb.js`](../server/tests/helpers/mockDb.js)).

- **Test Environment Isolation:** [`server/tests/setupEnv.js`](../server/tests/setupEnv.js) sets `NODE_ENV=test`, removes `MONGODB_URI`, and provides a test-only `JWT_SECRET`. [`server/tests/setup.js`](../server/tests/setup.js) blocks `mongoose.connect` and resets all in-memory data before and after every test (`beforeEach` / `afterEach`), so tests never touch production MongoDB Atlas data.
- **Total Suites:** 3 (`auth.test.js`, `donations.test.js`, `adminAndRoles.test.js`)
- **Total Test Cases:** 15 (5 test cases per team member)
- **Latest Execution Result:** `15 passed, 0 failed` (`Test Suites: 3 passed, 3 total`, `Time: 6.057 s`)

### Summary Table

| Group | Suite File | Assigned Member | Test IDs | Passed | Failed |
| --- | --- | --- | --- | --- | --- |
| 1. Authentication | `server/tests/auth.test.js` | Shubhdeep | TC01–TC05 | 5 | 0 |
| 2. Donation Workflows | `server/tests/donations.test.js` | Akhil | TC06–TC10 | 5 | 0 |
| 3. Dashboard and Admin | `server/tests/adminAndRoles.test.js` | Arsh | TC11–TC15 | 5 | 0 |
| **Total** | **3 Test Suites** | **3 Team Members** | **TC01–TC15** | **15** | **0** |

### How to Execute the Tests

Run the full suite sequentially from the repository root:

```bash
cd server
npm test
```

*(Configured in `server/package.json` as `"test": "jest --runInBand"`.)*

To run an individual teammate's suite during demonstration:

```bash
cd server
npx jest tests/auth.test.js --runInBand
npx jest tests/donations.test.js --runInBand
npx jest tests/adminAndRoles.test.js --runInBand
```

---

## Section 1: Authentication — Shubhdeep (TC01–TC05)

Source File: [`server/tests/auth.test.js`](../server/tests/auth.test.js)

### TC01 — Successful User Registration
- **Test Case ID:** TC01
- **Test Case Title:** Successful user registration creates a hashed user without exposing password
- **Module:** Authentication (`POST /api/auth/register`)
- **Assigned Team Member:** Shubhdeep
- **Objective:** Verify that registering a new donor stores normalized user data with a bcrypt-hashed password and returns a safe JSON response without the password or hash.
- **Preconditions:** In-memory database is empty (`resetMockDb()` ran before the test).
- **Test Steps:**
  1. Send `POST /api/auth/register` with `name: "Green Valley Bakery"`, `email: "  Baker@Example.com "`, `password: "StrongPassword123"`, `role: "donor"`, `phone: "9876501234"`, and `address: "10 Market Road"`.
  2. Inspect HTTP status, response body (`user`), and stored database record.
  3. Verify `bcrypt.compare("StrongPassword123", storedHash)`.
- **Expected Result:**
  - HTTP `201` with `message: "User registered successfully"`.
  - `res.body.user` contains `_id`, `name: "Green Valley Bakery"`, normalized `email: "baker@example.com"`, `role: "donor"`, and `password` is `undefined`.
  - Stored user count is `1`; stored password does not equal plaintext `"StrongPassword123"` and matches via `bcrypt.compare`.
- **Actual Result:** Executed in `server/tests/auth.test.js` (193 ms). Returned HTTP `201`, normalized email, omitted `password`, stored 1 user, and verified bcrypt hash match.
- **Status:** PASS

---

### TC02 — Duplicate Email Registration Rejection
- **Test Case ID:** TC02
- **Test Case Title:** Duplicate email registration is rejected with 409 Conflict
- **Module:** Authentication (`POST /api/auth/register`)
- **Assigned Team Member:** Shubhdeep
- **Objective:** Verify that attempting to register an already-used email (including different casing) is rejected with `409 Conflict` without creating a second account.
- **Preconditions:** One donor user with `email: "duplicate@example.com"` is seeded via `seedUser()`.
- **Test Steps:**
  1. Send `POST /api/auth/register` with `name: "Another Account"`, `email: "DUPLICATE@example.com"`, `password: "Password123"`, and `role: "ngo"`.
  2. Inspect HTTP status, error message, and user count in the in-memory store.
- **Expected Result:**
  - HTTP `409` with `message: "An account with this email address already exists"`.
  - User count in store remains `1`.
- **Actual Result:** Executed in `server/tests/auth.test.js` (92 ms). Duplicate registration triggered code `11000`, returned HTTP `409`, and kept user count at `1`.
- **Status:** PASS

---

### TC03 — Successful Login with Valid Credentials
- **Test Case ID:** TC03
- **Test Case Title:** Successful login with valid credentials returns a valid JWT and safe user info
- **Module:** Authentication (`POST /api/auth/login`)
- **Assigned Team Member:** Shubhdeep
- **Objective:** Verify that logging in with valid credentials (case/whitespace-insensitive email) returns a signed JWT containing user `id` and `role`, plus safe user profile fields.
- **Preconditions:** A donor user (`email: "kitchen@example.com"`, password `"KitchenPass99"`) is seeded via `seedUser()`.
- **Test Steps:**
  1. Send `POST /api/auth/login` with `email: "  KITCHEN@example.com "` and `password: "KitchenPass99"`.
  2. Verify token string, `res.body.user`, and `jwt.verify(res.body.token, process.env.JWT_SECRET)`.
- **Expected Result:**
  - HTTP `200` with `message: "Login successful"` and a string `token`.
  - `res.body.user` matches `{ name: "Sunrise Kitchen", email: "kitchen@example.com", role: "donor" }` with `password` undefined.
  - Decoded JWT payload has matching `id` and `role: "donor"`.
- **Actual Result:** Executed in `server/tests/auth.test.js` (12 ms). Returned HTTP `200`, verified JWT payload, and omitted `password`.
- **Status:** PASS

---

### TC04 — Login Rejection with Incorrect Password
- **Test Case ID:** TC04
- **Test Case Title:** Login rejection with incorrect password returns 401 without issuing a token
- **Module:** Authentication (`POST /api/auth/login`)
- **Assigned Team Member:** Shubhdeep
- **Objective:** Verify that submitting an incorrect password fails authentication with HTTP `401` and does not return a JWT or user object.
- **Preconditions:** An NGO user (`email: "care@example.com"`, password `"CorrectPassword1"`) is seeded via `seedUser()`.
- **Test Steps:**
  1. Send `POST /api/auth/login` with `email: "care@example.com"` and `password: "WrongPassword9"`.
  2. Inspect HTTP status and response payload.
- **Expected Result:**
  - HTTP `401` with `message: "Invalid email or password"`.
  - `res.body.token` and `res.body.user` are both `undefined`.
- **Actual Result:** Executed in `server/tests/auth.test.js` (8 ms). Returned HTTP `401` with `"Invalid email or password"` and no token or user fields.
- **Status:** PASS

---

### TC05 — Protected Route Rejection Without Valid JWT
- **Test Case ID:** TC05
- **Test Case Title:** Protected route rejects requests without a valid JWT
- **Module:** Authentication Middleware (`protect` across `/api/donations`, `/api/donations/my-requests`, `/api/admin/stats`)
- **Assigned Team Member:** Shubhdeep
- **Objective:** Verify that protected API endpoints reject missing and malformed JWT Bearer tokens with HTTP `401`.
- **Preconditions:** No valid authentication token is supplied.
- **Test Steps:**
  1. Send `POST /api/donations` without an `Authorization` header.
  2. Send `GET /api/donations/my-requests` with `Authorization: Bearer malformed.jwt.token`.
  3. Send `GET /api/admin/stats` without an `Authorization` header.
- **Expected Result:**
  - All three requests return HTTP `401`.
  - Missing-header response matches `/access denied/i`; malformed-token response matches `/authentication failed/i`.
- **Actual Result:** Executed in `server/tests/auth.test.js` (10 ms). All three unauthenticated/malformed requests returned HTTP `401` with matching auth error messages.
- **Status:** PASS

---

## Section 2: Donation Workflows — Akhil (TC06–TC10)

Source File: [`server/tests/donations.test.js`](../server/tests/donations.test.js)

### TC06 — Donor Creates a Donation
- **Test Case ID:** TC06
- **Test Case Title:** Donor can create a donation with server-enforced donor identity and status
- **Module:** Donations (`POST /api/donations`)
- **Assigned Team Member:** Akhil
- **Objective:** Verify that an authenticated donor can create a food donation while the backend ignores client-spoofed `status` and `donorName` values and derives ownership from the JWT.
- **Preconditions:** A `donor` user (`Harvest Bistro`) is seeded and issued a valid JWT via `issueTestToken(donor)`.
- **Test Steps:**
  1. Send `POST /api/donations` with donor Bearer token, valid food details (`title`, `category: "bakery"`, `quantity`, future `expiry`, `description`, `pickupLocation`, `pickupInstructions`), plus spoofed `status: "completed"` and `donorName: "Spoofed Donor Name"`.
  2. Inspect HTTP status, created record fields, and in-memory donations count.
- **Expected Result:**
  - HTTP `201` with truthy `_id` and `title: "Fresh Croissants & Muffins"`.
  - Server overrides spoofed fields: `status: "available"`, `donor: donor._id`, and `donorName: "Harvest Bistro"`.
  - In-memory donations collection has length `1`.
- **Actual Result:** Executed in `server/tests/donations.test.js` (34 ms). Created donation returned HTTP `201` with `status: "available"` and server-enforced donor identity.
- **Status:** PASS

---

### TC07 — NGO Claims an Available Donation
- **Test Case ID:** TC07
- **Test Case Title:** NGO can successfully claim an available donation and notifies the donor
- **Module:** Donation Claiming & Notifications (`POST /api/donations/:id/claim`)
- **Assigned Team Member:** Akhil
- **Objective:** Verify that an authenticated NGO can claim an `available` donation, updating status to `requested` with claim metadata and generating a `donation_claimed` notification for the donor.
- **Preconditions:** Donor user, NGO user (`Hope Hands NGO`), and an `available` donation (`Sourdough Loaves`) are seeded.
- **Test Steps:**
  1. Send `POST /api/donations/${donation._id}/claim` with the NGO's Bearer token.
  2. Inspect HTTP status, updated `donation` object, and generated notifications in the store.
- **Expected Result:**
  - HTTP `200` with `message: "Donation claimed successfully"`.
  - `res.body.donation` has `status: "requested"`, `claimedBy: ngo._id`, `claimedByName: "Hope Hands NGO"`, and truthy `claimedAt`.
  - Store contains `1` notification for `recipient: donor._id` with `type: "donation_claimed"`.
- **Actual Result:** Executed in `server/tests/donations.test.js` (13 ms). Returned HTTP `200`, updated donation claim fields, and generated 1 `donation_claimed` notification for the donor.
- **Status:** PASS

---

### TC08 — Double-Claim Prevention for a Second NGO
- **Test Case ID:** TC08
- **Test Case Title:** A second NGO cannot claim an already claimed donation
- **Module:** Donation Claiming (`POST /api/donations/:id/claim`)
- **Assigned Team Member:** Akhil
- **Objective:** Verify that atomic claim checking prevents a second NGO from claiming a donation after it has already been claimed.
- **Preconditions:** One donor, two NGOs (`First Rescue NGO`, `Second Rescue NGO`), and one `available` donation are seeded.
- **Test Steps:**
  1. First NGO sends `POST /api/donations/${donation._id}/claim` and succeeds (`200`).
  2. Second NGO sends `POST /api/donations/${donation._id}/claim` for the same donation ID.
  3. Inspect HTTP status, error message, and `claimedBy` in the store.
- **Expected Result:**
  - First claim returns HTTP `200`.
  - Second claim returns HTTP `409` with `message: "Donation cannot be claimed because it is already requested"`.
  - Donation `claimedBy` remains the first NGO's ID.
- **Actual Result:** Executed in `server/tests/donations.test.js` (18 ms). Second NGO received HTTP `409`, and ownership remained with `ngoOne`.
- **Status:** PASS

---

### TC09 — NGO Retrieves Its Own Request History
- **Test Case ID:** TC09
- **Test Case Title:** NGO can retrieve its own request history via GET /api/donations/my-requests
- **Module:** NGO Request History (`GET /api/donations/my-requests`)
- **Assigned Team Member:** Akhil
- **Objective:** Verify that `GET /api/donations/my-requests` returns only donations claimed by the logged-in NGO, excluding other NGOs' claims and unclaimed donations.
- **Preconditions:** Three donations are seeded: one claimed by `ngoOne`, one claimed by `ngoTwo`, and one `available` unclaimed donation.
- **Test Steps:**
  1. Send `GET /api/donations/my-requests` with `ngoOne`'s Bearer token.
  2. Inspect HTTP status and returned array contents.
- **Expected Result:**
  - HTTP `200` returning an array of length `1`.
  - Returned record matches `ownClaimed._id` and has `claimedBy: ngoOne._id`.
- **Actual Result:** Executed in `server/tests/donations.test.js` (13 ms). Returned HTTP `200` with exactly 1 item belonging to `ngoOne`.
- **Status:** PASS

---

### TC10 — Authorized Status Update Completes Donation
- **Test Case ID:** TC10
- **Test Case Title:** Authorized status update successfully completes a donation
- **Module:** Donation Status Management (`PATCH /api/donations/:id/status`)
- **Assigned Team Member:** Akhil
- **Objective:** Verify that unauthorized users cannot change donation status (`403`), while the claiming NGO can mark a `requested` donation `completed` and trigger a `donation_completed` notification for the donor.
- **Preconditions:** Donor (`Donor Market`), claiming NGO (`Community Pantry`), unrelated NGO (`Unrelated NGO`), and a `requested` donation claimed by `Community Pantry` are seeded.
- **Test Steps:**
  1. Send `PATCH /api/donations/${donation._id}/status` with `{ status: "completed" }` using `otherUser`'s token.
  2. Send `PATCH /api/donations/${donation._id}/status` with `{ status: "completed" }` using `claimingNgo`'s token.
  3. Inspect responses and generated notifications.
- **Expected Result:**
  - Unrelated NGO request returns HTTP `403`.
  - Claiming NGO request returns HTTP `200` with `message: "Donation status updated successfully"`, `donation.status: "completed"`, and truthy `completedAt`.
  - Store contains `1` notification for `recipient: donor._id` with `type: "donation_completed"`.
- **Actual Result:** Executed in `server/tests/donations.test.js` (24 ms). Unrelated NGO received `403`; claiming NGO completed the donation (`200`) and generated 1 `donation_completed` notification.
- **Status:** PASS

---

## Section 3: Dashboard and Admin — Arsh (TC11–TC15)

Source File: [`server/tests/adminAndRoles.test.js`](../server/tests/adminAndRoles.test.js)

### TC11 — Donor-Restricted API Access Control
- **Test Case ID:** TC11
- **Test Case Title:** Donor API access restricts donation creation exclusively to donors
- **Module:** Role-Based Access Control (`POST /api/donations`)
- **Assigned Team Member:** Arsh
- **Objective:** Verify that donation creation is restricted strictly to `donor` accounts and rejected (`403`) for `ngo` and `admin` accounts.
- **Preconditions:** Three users (`donor`, `ngo`, `admin`) are seeded with valid JWTs.
- **Test Steps:**
  1. Send `POST /api/donations` with a valid payload using the `ngo` JWT.
  2. Send `POST /api/donations` with the same payload using the `admin` JWT.
  3. Send `POST /api/donations` with the same payload using the `donor` JWT.
- **Expected Result:**
  - `ngo` request returns HTTP `403` with `message: "Access forbidden. Only donors can create donations"`.
  - `admin` request returns HTTP `403`.
  - `donor` request succeeds with HTTP `201`.
- **Actual Result:** Executed in `server/tests/adminAndRoles.test.js` (98 ms). Rejected NGO (`403`) and Admin (`403`), and allowed Donor (`201`).
- **Status:** PASS

---

### TC12 — NGO-Restricted API Access Control
- **Test Case ID:** TC12
- **Test Case Title:** NGO API access restricts request history and claiming exclusively to NGOs
- **Module:** Role-Based Access Control (`GET /api/donations/my-requests`, `POST /api/donations/:id/claim`)
- **Assigned Team Member:** Arsh
- **Objective:** Verify that NGO request history retrieval and donation claiming are restricted strictly to `ngo` accounts and return `403` for `donor` and `admin` users.
- **Preconditions:** Three users (`donor`, `ngo`, `admin`) and an `available` donation are seeded.
- **Test Steps:**
  1. Send `GET /api/donations/my-requests` as `donor`.
  2. Send `POST /api/donations/${donation._id}/claim` as `donor`.
  3. Send `GET /api/donations/my-requests` as `admin`.
  4. Send `GET /api/donations/my-requests` as `ngo`.
- **Expected Result:**
  - `donor` on `/my-requests` returns HTTP `403` with `message: "Access forbidden. Only NGOs can view claimed requests"`.
  - `donor` on `/claim` returns HTTP `403`.
  - `admin` on `/my-requests` returns HTTP `403`.
  - `ngo` on `/my-requests` returns HTTP `200` with an array body.
- **Actual Result:** Executed in `server/tests/adminAndRoles.test.js` (56 ms). Returned `403` for donor/admin and `200` array for NGO.
- **Status:** PASS

---

### TC13 — Admin Retrieves Registered Users Safely
- **Test Case ID:** TC13
- **Test Case Title:** Admin can retrieve user data with safe fields only
- **Module:** Admin Oversight (`GET /api/admin/users`)
- **Assigned Team Member:** Arsh
- **Objective:** Verify that an authenticated admin can retrieve all registered users (and filter by `?role=ngo`) while strictly omitting passwords and hashes.
- **Preconditions:** Three users are seeded: 1 `admin`, 1 `donor`, and 1 `ngo`.
- **Test Steps:**
  1. Send `GET /api/admin/users` using the `admin` JWT.
  2. Inspect every user object in `res.body` to verify safe fields and ensure `password` is `undefined`.
  3. Send `GET /api/admin/users?role=ngo` using the `admin` JWT.
- **Expected Result:**
  - Unfiltered call returns HTTP `200` with an array of `3` users; each user has `_id`, `email`, and `role`, and `user.password` is `undefined`.
  - Filtered call (`?role=ngo`) returns HTTP `200` with `1` user whose email is `"ngob@example.com"`.
- **Actual Result:** Executed in `server/tests/adminAndRoles.test.js` (26 ms). Returned 3 users without passwords on unfiltered query and 1 matching NGO on filtered query.
- **Status:** PASS

---

### TC14 — Non-Admin Rejection on Admin Endpoints
- **Test Case ID:** TC14
- **Test Case Title:** Non-admin users cannot access admin endpoints
- **Module:** Admin Oversight (`GET /api/admin/users`, `GET /api/admin/donations`, `GET /api/admin/stats`)
- **Assigned Team Member:** Arsh
- **Objective:** Verify that `donor` and `ngo` users are blocked (`403 Forbidden`) across all administrative endpoints.
- **Preconditions:** One `donor` and one `ngo` user are seeded with valid JWTs.
- **Test Steps:**
  1. For each endpoint (`/api/admin/users`, `/api/admin/donations`, `/api/admin/stats`), send `GET` using the `donor` JWT.
  2. For each of the same three endpoints, send `GET` using the `ngo` JWT.
- **Expected Result:**
  - Every request returns HTTP `403` with a message matching `/insufficient permissions/i`.
- **Actual Result:** Executed in `server/tests/adminAndRoles.test.js` (56 ms). All 6 non-admin requests across the 3 endpoints returned HTTP `403`.
- **Status:** PASS

---

### TC15 — Admin Platform Statistics Accuracy
- **Test Case ID:** TC15
- **Test Case Title:** Admin statistics endpoint returns accurate user and donation counts
- **Module:** Admin Oversight (`GET /api/admin/stats`)
- **Assigned Team Member:** Arsh
- **Objective:** Verify that `GET /api/admin/stats` computes exact breakdown counts across all user roles and donation lifecycle statuses.
- **Preconditions:** Seeded dataset with 5 users (`2` donors, `2` NGOs, `1` admin) and 5 donations (`2` available, `1` requested, `1` completed, `1` cancelled).
- **Test Steps:**
  1. Send `GET /api/admin/stats` using the `admin` JWT.
  2. Compare returned `users` and `donations` summary object against exact seeded counts.
- **Expected Result:**
  - HTTP `200` with exact JSON body:
    ```json
    {
      "users": { "total": 5, "donors": 2, "ngos": 2, "admins": 1 },
      "donations": { "total": 5, "available": 2, "requested": 1, "completed": 1, "cancelled": 1 }
    }
    ```
- **Actual Result:** Executed in `server/tests/adminAndRoles.test.js` (33 ms). Returned HTTP `200` matching all user and donation breakdown counts identically.
- **Status:** PASS
