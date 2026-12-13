/**
 * Claim Expiry & Concurrency Guard Tests (POST /api/donations/:id/claim)
 * Verifies that expired or invalid-expiry donations cannot be claimed atomically,
 * while future-expiry, concurrent-claim (409), and missing-record (404) rules hold.
 */

const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");
const { seedUser, seedDonation, issueTestToken, getDbSnapshot } = require("./helpers/mockDb");

describe("Donation Claim Expiry Rules — POST /api/donations/:id/claim", () => {
  test("1. Accepts claiming an available donation with a future expiry date", async () => {
    const donor = await seedUser({ name: "Fresh Donor", email: "exp_donor1@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Active NGO", email: "exp_ngo1@example.com", role: "ngo" });
    const donation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Valid Future Listing",
      status: "available",
      expiry: new Date(Date.now() + 60 * 60 * 1000)
    });

    const res = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Donation claimed successfully");
    expect(res.body.donation.status).toBe("requested");
    expect(res.body.donation.claimedBy).toBe(ngo._id);
  });

  test("2. Rejects claiming an available donation whose expiry timestamp is in the past", async () => {
    const donor = await seedUser({ name: "Past Donor", email: "exp_donor2@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Rescue NGO", email: "exp_ngo2@example.com", role: "ngo" });
    const expiredDonation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Expired Salad Bowls",
      status: "available",
      expiry: new Date(Date.now() - 60 * 1000)
    });

    const res = await request(app)
      .post(`/api/donations/${expiredDonation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Donation cannot be claimed because it has expired");

    const stored = getDbSnapshot().donations.find((d) => d._id === expiredDonation._id);
    expect(stored.status).toBe("available");
    expect(stored.claimedBy).toBeNull();
    expect(getDbSnapshot().notifications).toHaveLength(0);
  });

  test("3. Rejects claiming an available donation with missing or invalid expiry date", async () => {
    const donor = await seedUser({ name: "Edge Donor", email: "exp_donor3@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Edge NGO", email: "exp_ngo3@example.com", role: "ngo" });

    const missingExpiry = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Missing Expiry Listing",
      status: "available",
      expiry: null
    });
    const invalidExpiry = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Invalid Expiry Listing",
      status: "available",
      expiry: "not-a-valid-date"
    });

    const missingRes = await request(app)
      .post(`/api/donations/${missingExpiry._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.message).toBe("Donation cannot be claimed because its expiry date is invalid");

    const invalidRes = await request(app)
      .post(`/api/donations/${invalidExpiry._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.message).toBe("Donation cannot be claimed because its expiry date is invalid");

    expect(getDbSnapshot().notifications).toHaveLength(0);
  });

  test("4. Preserves concurrent claim conflict (409) and missing ID (404)", async () => {
    const donor = await seedUser({ name: "Race Donor", email: "exp_donor4@example.com", role: "donor" });
    const ngo1 = await seedUser({ name: "First NGO", email: "exp_ngo4a@example.com", role: "ngo" });
    const ngo2 = await seedUser({ name: "Second NGO", email: "exp_ngo4b@example.com", role: "ngo" });

    const validFuture = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Concurrent Fresh Loaves",
      status: "available",
      expiry: new Date(Date.now() + 2 * 60 * 60 * 1000)
    });

    const [claimA, claimB] = await Promise.all([
      request(app).post(`/api/donations/${validFuture._id}/claim`).set("Authorization", `Bearer ${issueTestToken(ngo1)}`),
      request(app).post(`/api/donations/${validFuture._id}/claim`).set("Authorization", `Bearer ${issueTestToken(ngo2)}`)
    ]);

    const statuses = [claimA.status, claimB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await request(app)
      .post(`/api/donations/${missingId}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo1)}`);
    expect(missingRes.status).toBe(404);
  });

  test("5. Rejects claiming donations already in requested, completed, or cancelled statuses (409)", async () => {
    const donor = await seedUser({ name: "Status Donor", email: "exp_donor5@example.com", role: "donor" });
    const originalNgo = await seedUser({ name: "Original NGO", email: "exp_ngo5a@example.com", role: "ngo" });
    const attemptingNgo = await seedUser({ name: "Attempting NGO", email: "exp_ngo5b@example.com", role: "ngo" });

    const futureExpiry = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const originalClaimedAt = new Date(Date.now() - 60 * 60 * 1000);
    const completedAt = new Date(Date.now() - 30 * 60 * 1000);
    const cancelledAt = new Date(Date.now() - 15 * 60 * 1000);

    const requestedDonation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Already Requested Produce",
      status: "requested",
      expiry: futureExpiry,
      claimedBy: originalNgo._id,
      claimedByName: originalNgo.name,
      claimedAt: originalClaimedAt
    });

    const completedDonation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Already Completed Meals",
      status: "completed",
      expiry: futureExpiry,
      claimedBy: originalNgo._id,
      claimedByName: originalNgo.name,
      claimedAt: originalClaimedAt,
      completedAt
    });

    const cancelledDonation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Already Cancelled Bread",
      status: "cancelled",
      expiry: futureExpiry,
      claimedBy: null,
      claimedByName: "",
      cancelledAt
    });

    const token = issueTestToken(attemptingNgo);

    const requestedRes = await request(app)
      .post(`/api/donations/${requestedDonation._id}/claim`)
      .set("Authorization", `Bearer ${token}`);
    expect(requestedRes.status).toBe(409);
    expect(requestedRes.body.message).toBe("Donation cannot be claimed because it is already requested");

    const completedRes = await request(app)
      .post(`/api/donations/${completedDonation._id}/claim`)
      .set("Authorization", `Bearer ${token}`);
    expect(completedRes.status).toBe(409);
    expect(completedRes.body.message).toBe("Donation cannot be claimed because it is already completed");

    const cancelledRes = await request(app)
      .post(`/api/donations/${cancelledDonation._id}/claim`)
      .set("Authorization", `Bearer ${token}`);
    expect(cancelledRes.status).toBe(409);
    expect(cancelledRes.body.message).toBe("Donation cannot be claimed because it is already cancelled");

    const snapshot = getDbSnapshot();
    const storedRequested = snapshot.donations.find((d) => d._id === requestedDonation._id);
    expect(storedRequested.status).toBe("requested");
    expect(storedRequested.claimedBy).toBe(originalNgo._id);
    expect(storedRequested.claimedByName).toBe(originalNgo.name);
    expect(new Date(storedRequested.claimedAt).getTime()).toBe(originalClaimedAt.getTime());

    const storedCompleted = snapshot.donations.find((d) => d._id === completedDonation._id);
    expect(storedCompleted.status).toBe("completed");
    expect(storedCompleted.claimedBy).toBe(originalNgo._id);
    expect(storedCompleted.claimedByName).toBe(originalNgo.name);
    expect(new Date(storedCompleted.claimedAt).getTime()).toBe(originalClaimedAt.getTime());
    expect(new Date(storedCompleted.completedAt).getTime()).toBe(completedAt.getTime());

    const storedCancelled = snapshot.donations.find((d) => d._id === cancelledDonation._id);
    expect(storedCancelled.status).toBe("cancelled");
    expect(storedCancelled.claimedBy).toBeNull();
    expect(storedCancelled.claimedByName).toBe("");
    expect(storedCancelled.claimedAt).toBeNull();
    expect(new Date(storedCancelled.cancelledAt).getTime()).toBe(cancelledAt.getTime());

    expect(snapshot.notifications).toHaveLength(0);
  });
});
