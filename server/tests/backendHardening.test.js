/**
 * Backend Hardening, Validation & Lifecycle Edge-Case Tests
 * Covers live DB role re-checks on createDonation, validation errors,
 * status transition boundaries on PATCH /api/donations/:id/status, and Express 404/JSON error middleware.
 */

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");
const Donation = require("../models/Donation");
const { seedUser, seedDonation, issueTestToken, getDbSnapshot } = require("./helpers/mockDb");

describe("Backend Hardening — Role Verification, Status Transitions & Error Middleware", () => {
  test("1. POST /api/donations rejects a stale donor JWT when DB user role is no longer donor", async () => {
    const reassignedUser = await seedUser({
      name: "Former Donor User",
      email: "reassigned_creator@example.com",
      role: "ngo"
    });

    const staleDonorJwt = jwt.sign(
      { id: reassignedUser._id, role: "donor" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    const res = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${staleDonorJwt}`)
      .send({
        title: "Unauthorized Meals",
        category: "prepared",
        quantity: "5 Boxes",
        expiry: new Date(Date.now() + 3600000).toISOString(),
        description: "Freshly cooked meal trays.",
        pickupLocation: "10 Test Street",
        pickupInstructions: "Front counter"
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Access forbidden. Only donors can create donations");
    expect(getDbSnapshot().donations).toHaveLength(0);
  });

  test("2. POST /api/donations rejects missing user (401), invalid bodies (400), and schema validation failures (400)", async () => {
    const deletedUserToken = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString(), role: "donor" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    const missingUserRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${deletedUserToken}`)
      .send({ title: "No User" });
    expect(missingUserRes.status).toBe(401);

    const donor = await seedUser({ name: "Active Donor", email: "valid_creator@example.com", role: "donor" });
    const donorToken = issueTestToken(donor);

    const arrayBodyRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${donorToken}`)
      .send(["bad"]);
    expect(arrayBodyRes.status).toBe(400);

    const validationRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${donorToken}`)
      .send({ title: "Incomplete Listing" });
    expect(validationRes.status).toBe(400);
    expect(validationRes.body.message).toBe("Validation failed");
    expect(Array.isArray(validationRes.body.errors)).toBe(true);
    expect(validationRes.body.errors.length).toBeGreaterThan(0);

    const badExpiryRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${donorToken}`)
      .send({
        title: "Bad Date Batch",
        category: "bakery",
        quantity: "4 Boxes",
        expiry: "not-a-date",
        description: "Bread packs.",
        pickupLocation: "Main Street",
        pickupInstructions: "Door A"
      });
    expect(badExpiryRes.status).toBe(400);
  });

  test("3. PATCH /api/donations/:id/status enforces invalid IDs, unauthorized roles, transition rules, and conflicts", async () => {
    const donorOwner = await seedUser({ name: "Owner Donor", email: "status_owner@example.com", role: "donor" });
    const otherDonor = await seedUser({ name: "Other Donor", email: "status_other_donor@example.com", role: "donor" });
    const claimingNgo = await seedUser({ name: "Claim NGO", email: "status_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Admin", email: "status_admin@example.com", role: "admin" });

    const availableItem = seedDonation({ donor: donorOwner._id, donorName: donorOwner.name, status: "available" });
    const completedItem = seedDonation({
      donor: donorOwner._id,
      donorName: donorOwner.name,
      status: "completed",
      claimedBy: claimingNgo._id,
      claimedByName: claimingNgo.name
    });

    // Invalid ID & invalid status value -> 400
    const badIdRes = await request(app)
      .patch("/api/donations/bad-id/status")
      .set("Authorization", `Bearer ${issueTestToken(donorOwner)}`)
      .send({ status: "cancelled" });
    expect(badIdRes.status).toBe(400);

    const badStatusRes = await request(app)
      .patch(`/api/donations/${availableItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(donorOwner)}`)
      .send({ status: "requested" });
    expect(badStatusRes.status).toBe(400);

    // Non-owner donor -> 403
    const nonOwnerRes = await request(app)
      .patch(`/api/donations/${availableItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(otherDonor)}`)
      .send({ status: "cancelled" });
    expect(nonOwnerRes.status).toBe(403);

    // Cannot mark 'available' -> 'completed' before claim -> 400
    const prematureCompleteRes = await request(app)
      .patch(`/api/donations/${availableItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(donorOwner)}`)
      .send({ status: "completed" });
    expect(prematureCompleteRes.status).toBe(400);

    // Cannot transition terminal 'completed' -> 'cancelled' -> 400
    const terminalRes = await request(app)
      .patch(`/api/donations/${completedItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(admin)}`)
      .send({ status: "cancelled" });
    expect(terminalRes.status).toBe(400);

    // Concurrent status conflict during atomic update -> 409
    const originalFindOneAndUpdate = Donation.findOneAndUpdate;
    Donation.findOneAndUpdate = async () => null;
    try {
      const conflictRes = await request(app)
        .patch(`/api/donations/${availableItem._id}/status`)
        .set("Authorization", `Bearer ${issueTestToken(donorOwner)}`)
        .send({ status: "cancelled" });
      expect(conflictRes.status).toBe(409);
    } finally {
      Donation.findOneAndUpdate = originalFindOneAndUpdate;
    }

    // Valid donor owner cancellation succeeds -> 200
    const cancelRes = await request(app)
      .patch(`/api/donations/${availableItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(donorOwner)}`)
      .send({ status: "cancelled" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.donation.status).toBe("cancelled");
    expect(cancelRes.body.donation.cancelledAt).toBeTruthy();
  });

  test("4. Express root metadata, JSON 404 handler, and malformed JSON 400 error handler respond cleanly", async () => {
    const rootRes = await request(app).get("/");
    expect(rootRes.status).toBe(200);
    expect(rootRes.body.name).toBe("FoodBridge API");
    expect(rootRes.body.endpoints.health).toBe("/api/health");

    const notFoundRes = await request(app).get("/api/nonexistent-route");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.message).toContain("/api/nonexistent-route");

    const badJsonRes = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email":"broken');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.message).toBe("Invalid JSON payload in request body");
  });

  test("5. GET /api/donations/my-requests enforces live DB NGO role and register rejects whitespace-only passwords", async () => {
    const formerNgo = await seedUser({
      name: "Former NGO Account",
      email: "reassigned_ngo_req@example.com",
      role: "donor"
    });
    const staleNgoToken = jwt.sign(
      { id: formerNgo._id, role: "ngo" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    const myReqRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${staleNgoToken}`);
    expect(myReqRes.status).toBe(403);
    expect(myReqRes.body.message).toBe("Access forbidden. Only NGOs can view claimed requests");

    const wsPassRes = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Space Password",
        email: "spacepass@example.com",
        password: "      ",
        role: "donor"
      });
    expect(wsPassRes.status).toBe(400);
    expect(wsPassRes.body.message).toBe("Password is required");
  });
});
