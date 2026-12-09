/**
 * Group 2 — Donation Workflows Tests (5 tests)
 * Teammate Responsibility: Akhil
 * Coverage: Donation creation, NGO claiming, double-claim protection, NGO request history, and status completion.
 */

const request = require("supertest");
const app = require("../server");
const { seedUser, seedDonation, issueTestToken, getDbSnapshot } = require("./helpers/mockDb");

describe("Group 2 — Donation Workflows", () => {
  test("1. Donor can create a donation with server-enforced donor identity and status", async () => {
    const donor = await seedUser({ name: "Harvest Bistro", email: "bistro@example.com", role: "donor" });
    const token = issueTestToken(donor);
    const futureExpiry = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    const res = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Fresh Croissants & Muffins",
        category: "bakery",
        quantity: "25 Pieces",
        expiry: futureExpiry,
        description: "End-of-day assorted croissants packaged safely.",
        pickupLocation: "22 Elm Avenue",
        pickupInstructions: "Ring back delivery bell.",
        status: "completed",
        donorName: "Spoofed Donor Name"
      });

    expect(res.status).toBe(201);
    expect(res.body._id).toBeTruthy();
    expect(res.body.title).toBe("Fresh Croissants & Muffins");
    expect(res.body.status).toBe("available");
    expect(res.body.donor).toBe(donor._id);
    expect(res.body.donorName).toBe("Harvest Bistro");
    expect(getDbSnapshot().donations).toHaveLength(1);
  });

  test("2. NGO can successfully claim an available donation and notifies the donor", async () => {
    const donor = await seedUser({ name: "Donor Bakery", email: "donor_bakery@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Hope Hands NGO", email: "hopehands@example.com", role: "ngo" });
    const donation = seedDonation({ donor: donor._id, donorName: donor.name, title: "Sourdough Loaves", status: "available" });
    const ngoToken = issueTestToken(ngo);

    const res = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${ngoToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Donation claimed successfully");
    expect(res.body.donation.status).toBe("requested");
    expect(res.body.donation.claimedBy).toBe(ngo._id);
    expect(res.body.donation.claimedByName).toBe("Hope Hands NGO");
    expect(res.body.donation.claimedAt).toBeTruthy();

    const notifications = getDbSnapshot().notifications;
    expect(notifications).toHaveLength(1);
    expect(notifications[0].recipient).toBe(donor._id);
    expect(notifications[0].type).toBe("donation_claimed");
  });

  test("3. A second NGO cannot claim an already claimed donation", async () => {
    const donor = await seedUser({ name: "City Cafe", email: "cafe@example.com", role: "donor" });
    const ngoOne = await seedUser({ name: "First Rescue NGO", email: "ngo1@example.com", role: "ngo" });
    const ngoTwo = await seedUser({ name: "Second Rescue NGO", email: "ngo2@example.com", role: "ngo" });
    const donation = seedDonation({ donor: donor._id, donorName: donor.name, status: "available" });

    const firstClaim = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngoOne)}`);
    expect(firstClaim.status).toBe(200);

    const secondClaim = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);

    expect(secondClaim.status).toBe(409);
    expect(secondClaim.body.message).toBe("Donation cannot be claimed because it is already requested");

    const updatedDonation = getDbSnapshot().donations.find((d) => d._id === donation._id);
    expect(updatedDonation.claimedBy).toBe(ngoOne._id);
  });

  test("4. NGO can retrieve its own request history via GET /api/donations/my-requests", async () => {
    const donor = await seedUser({ name: "Daily Kitchen", email: "daily@example.com", role: "donor" });
    const ngoOne = await seedUser({ name: "Alpha Relief", email: "alpha@example.com", role: "ngo" });
    const ngoTwo = await seedUser({ name: "Beta Relief", email: "beta@example.com", role: "ngo" });

    const ownClaimed = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Vegetable Biryani Trays",
      status: "requested",
      claimedBy: ngoOne._id,
      claimedByName: ngoOne.name,
      claimedAt: new Date()
    });
    seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Other NGO Claimed Item",
      status: "requested",
      claimedBy: ngoTwo._id,
      claimedByName: ngoTwo.name,
      claimedAt: new Date()
    });
    seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Unclaimed Available Item",
      status: "available"
    });

    const res = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${issueTestToken(ngoOne)}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]._id).toBe(ownClaimed._id);
    expect(res.body[0].claimedBy).toBe(ngoOne._id);
  });

  test("5. Authorized status update successfully completes a donation", async () => {
    const donor = await seedUser({ name: "Donor Market", email: "market@example.com", role: "donor" });
    const claimingNgo = await seedUser({ name: "Community Pantry", email: "pantry@example.com", role: "ngo" });
    const otherUser = await seedUser({ name: "Unrelated NGO", email: "other_ngo@example.com", role: "ngo" });

    const donation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Dairy Milk Crates",
      status: "requested",
      claimedBy: claimingNgo._id,
      claimedByName: claimingNgo.name,
      claimedAt: new Date()
    });

    const forbiddenRes = await request(app)
      .patch(`/api/donations/${donation._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(otherUser)}`)
      .send({ status: "completed" });
    expect(forbiddenRes.status).toBe(403);

    const completeRes = await request(app)
      .patch(`/api/donations/${donation._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(claimingNgo)}`)
      .send({ status: "completed" });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.message).toBe("Donation status updated successfully");
    expect(completeRes.body.donation.status).toBe("completed");
    expect(completeRes.body.donation.completedAt).toBeTruthy();

    const notifications = getDbSnapshot().notifications;
    expect(notifications).toHaveLength(1);
    expect(notifications[0].recipient).toBe(donor._id);
    expect(notifications[0].type).toBe("donation_completed");
  });
});
