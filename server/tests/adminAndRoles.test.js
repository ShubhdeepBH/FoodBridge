/**
 * Group 3 — Dashboard and Admin Oversight Tests (5 tests)
 * Teammate Responsibility: Arsh
 * Coverage: Donor/NGO role-restricted endpoints, admin user oversight without password leaks,
 * non-admin access rejection, and accurate platform statistics.
 */

const request = require("supertest");
const app = require("../server");
const { seedUser, seedDonation, issueTestToken } = require("./helpers/mockDb");

describe("Group 3 — Dashboard and Admin", () => {
  test("1. Donor API access restricts donation creation exclusively to donors", async () => {
    const donor = await seedUser({ name: "Oakwood Bakery", email: "oakwood@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Feed Forward NGO", email: "feedforward@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Platform Admin", email: "admin1@example.com", role: "admin" });

    const payload = {
      title: "Mixed Produce Boxes",
      category: "produce",
      quantity: "8 kg",
      expiry: new Date(Date.now() + 86400000).toISOString(),
      description: "Fresh apples and carrots.",
      pickupLocation: "50 Orchard Lane",
      pickupInstructions: "Collect from reception."
    };

    const ngoRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`)
      .send(payload);
    expect(ngoRes.status).toBe(403);
    expect(ngoRes.body.message).toBe("Access forbidden. Only donors can create donations");

    const adminRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`)
      .send(payload);
    expect(adminRes.status).toBe(403);

    const donorRes = await request(app)
      .post("/api/donations")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`)
      .send(payload);
    expect(donorRes.status).toBe(201);
  });

  test("2. NGO API access restricts request history and claiming exclusively to NGOs", async () => {
    const donor = await seedUser({ name: "Corner Diner", email: "diner@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Metro Relief NGO", email: "metro@example.com", role: "ngo" });
    const admin = await seedUser({ name: "System Admin", email: "admin2@example.com", role: "admin" });
    const donation = seedDonation({ donor: donor._id, donorName: donor.name, status: "available" });

    const donorRequestsRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorRequestsRes.status).toBe(403);
    expect(donorRequestsRes.body.message).toBe("Access forbidden. Only NGOs can view claimed requests");

    const donorClaimRes = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorClaimRes.status).toBe(403);

    const adminRequestsRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(adminRequestsRes.status).toBe(403);

    const ngoRequestsRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(ngoRequestsRes.status).toBe(200);
    expect(Array.isArray(ngoRequestsRes.body)).toBe(true);
  });

  test("3. Admin can retrieve user data with safe fields only", async () => {
    const admin = await seedUser({ name: "FoodBridge Admin", email: "admin3@example.com", role: "admin" });
    await seedUser({ name: "Donor A", email: "donora@example.com", role: "donor", rawPassword: "SecretPassword1" });
    await seedUser({ name: "NGO B", email: "ngob@example.com", role: "ngo", rawPassword: "SecretPassword2" });

    const res = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(3);

    res.body.forEach((user) => {
      expect(user._id).toBeTruthy();
      expect(user.email).toBeTruthy();
      expect(user.role).toBeTruthy();
      expect(user.password).toBeUndefined();
    });

    const filteredRes = await request(app)
      .get("/api/admin/users?role=ngo")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body).toHaveLength(1);
    expect(filteredRes.body[0].email).toBe("ngob@example.com");
  });

  test("4. Non-admin users cannot access admin endpoints", async () => {
    const donor = await seedUser({ name: "Normal Donor", email: "normaldonor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Normal NGO", email: "normalngo@example.com", role: "ngo" });

    const endpoints = ["/api/admin/users", "/api/admin/donations", "/api/admin/stats"];

    for (const endpoint of endpoints) {
      const donorRes = await request(app)
        .get(endpoint)
        .set("Authorization", `Bearer ${issueTestToken(donor)}`);
      expect(donorRes.status).toBe(403);
      expect(donorRes.body.message).toMatch(/insufficient permissions/i);

      const ngoRes = await request(app)
        .get(endpoint)
        .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
      expect(ngoRes.status).toBe(403);
      expect(ngoRes.body.message).toMatch(/insufficient permissions/i);
    }
  });

  test("5. Admin statistics endpoint returns accurate user and donation counts", async () => {
    const admin = await seedUser({ name: "Stats Admin", email: "statsadmin@example.com", role: "admin" });
    const donor1 = await seedUser({ name: "Donor One", email: "d1@example.com", role: "donor" });
    const donor2 = await seedUser({ name: "Donor Two", email: "d2@example.com", role: "donor" });
    const ngo1 = await seedUser({ name: "NGO One", email: "n1@example.com", role: "ngo" });
    await seedUser({ name: "NGO Two", email: "n2@example.com", role: "ngo" });

    seedDonation({ donor: donor1._id, donorName: donor1.name, status: "available" });
    seedDonation({ donor: donor2._id, donorName: donor2.name, status: "available" });
    seedDonation({ donor: donor1._id, donorName: donor1.name, status: "requested", claimedBy: ngo1._id, claimedByName: ngo1.name });
    seedDonation({ donor: donor2._id, donorName: donor2.name, status: "completed", claimedBy: ngo1._id, claimedByName: ngo1.name });
    seedDonation({ donor: donor1._id, donorName: donor1.name, status: "cancelled" });

    const res = await request(app)
      .get("/api/admin/stats")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      users: {
        total: 5,
        donors: 2,
        ngos: 2,
        admins: 1
      },
      donations: {
        total: 5,
        available: 2,
        requested: 1,
        completed: 1,
        cancelled: 1
      }
    });
  });
});
