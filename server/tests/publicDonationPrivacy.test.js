/**
 * Public Donation Privacy & Field Projection Tests
 * Verifies that unauthenticated and unauthorized callers never receive
 * pickup addresses, pickup instructions, or claimant metadata from GET /api/donations or GET /api/donations/:id,
 * while authorized owners, claiming NGOs, admins, and authenticated NGO workflows preserve access.
 */

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");
const User = require("../models/User");
const { seedUser, seedDonation, issueTestToken } = require("./helpers/mockDb");

const SENSITIVE_FIELDS = [
  "pickupLocation",
  "pickupInstructions",
  "claimedBy",
  "claimedByName",
  "claimedAt",
  "completedAt",
  "cancelledAt",
  "donor"
];

describe("Public Donation Privacy — GET /api/donations and GET /api/donations/:id", () => {
  test("1. Anonymous GET /api/donations excludes pickup locations, instructions, and claimant metadata", async () => {
    const donor = await seedUser({ name: "Private Kitchen", email: "priv_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Private NGO", email: "priv_ngo@example.com", role: "ngo" });

    seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Available Soup Pots",
      category: "prepared",
      quantity: "12 Pots",
      description: "Hot lentil soup ready for rescue.",
      pickupLocation: "Secret Alley 42B, Loading Bay",
      pickupInstructions: "Gate code 9942 ask Chef Sam",
      status: "available"
    });
    seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Claimed Bread Batch",
      category: "bakery",
      quantity: "20 Loaves",
      pickupLocation: "Secret Alley 42B, Loading Bay",
      pickupInstructions: "Call back door buzzer",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const res = await request(app).get("/api/donations");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(2);

    res.body.forEach((item) => {
      expect(item._id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.category).toBeTruthy();
      expect(item.quantity).toBeTruthy();
      expect(item.donorName).toBe("Private Kitchen");
      expect(item.status).toBeTruthy();
      SENSITIVE_FIELDS.forEach((field) => {
        expect(item[field]).toBeUndefined();
      });
    });
  });

  test("2. Anonymous and invalid-token GET /api/donations/:id exclude pickup and claim metadata", async () => {
    const donor = await seedUser({ name: "Bakery Co", email: "bakeryco@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Claimant Org", email: "claimant@example.com", role: "ngo" });

    const claimed = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Evening Pastry Trays",
      pickupLocation: "99 Private Street Apt 4",
      pickupInstructions: "Ask guard for key #12",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const guestRes = await request(app).get(`/api/donations/${claimed._id}`);
    expect(guestRes.status).toBe(200);
    expect(guestRes.body.title).toBe("Evening Pastry Trays");
    expect(guestRes.body.donorName).toBe("Bakery Co");
    SENSITIVE_FIELDS.forEach((field) => {
      expect(guestRes.body[field]).toBeUndefined();
    });

    const invalidTokenRes = await request(app)
      .get(`/api/donations/${claimed._id}`)
      .set("Authorization", "Bearer malformed.token.here");
    expect(invalidTokenRes.status).toBe(200);
    SENSITIVE_FIELDS.forEach((field) => {
      expect(invalidTokenRes.body[field]).toBeUndefined();
    });
  });

  test("3. Donor owner receives private details for own listings only, while other donors see public previews", async () => {
    const ownerDonor = await seedUser({ name: "Owner Kitchen", email: "owner_k@example.com", role: "donor" });
    const otherDonor = await seedUser({ name: "Other Kitchen", email: "other_k@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Partner NGO", email: "partner_ngo@example.com", role: "ngo" });

    const ownerDonation = seedDonation({
      donor: ownerDonor._id,
      donorName: ownerDonor.name,
      title: "Owner Requested Item",
      pickupLocation: "100 Owner Way",
      pickupInstructions: "Dock 3",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const ownerDetail = await request(app)
      .get(`/api/donations/${ownerDonation._id}`)
      .set("Authorization", `Bearer ${issueTestToken(ownerDonor)}`);
    expect(ownerDetail.status).toBe(200);
    expect(ownerDetail.body.donor).toBe(ownerDonor._id);
    expect(ownerDetail.body.pickupLocation).toBe("100 Owner Way");
    expect(ownerDetail.body.pickupInstructions).toBe("Dock 3");
    expect(ownerDetail.body.claimedByName).toBe("Partner NGO");

    const otherDonorDetail = await request(app)
      .get(`/api/donations/${ownerDonation._id}`)
      .set("Authorization", `Bearer ${issueTestToken(otherDonor)}`);
    expect(otherDonorDetail.status).toBe(200);
    SENSITIVE_FIELDS.forEach((field) => {
      expect(otherDonorDetail.body[field]).toBeUndefined();
    });
  });

  test("4. Unrelated NGO cannot see pickup details before claim or on other NGOs' claims; claiming NGO retains post-claim access", async () => {
    const donor = await seedUser({ name: "City Diner", email: "citydiner@example.com", role: "donor" });
    const ngoOne = await seedUser({ name: "NGO Alpha", email: "alpha_ngo@example.com", role: "ngo" });
    const ngoTwo = await seedUser({ name: "NGO Beta", email: "beta_ngo@example.com", role: "ngo" });

    const availableItem = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Available Fruit Crates",
      pickupLocation: "15 Orchard Rd",
      pickupInstructions: "Front desk pickup",
      status: "available"
    });
    const claimedByOne = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Claimed By Alpha",
      pickupLocation: "15 Orchard Rd",
      pickupInstructions: "Side kitchen door",
      status: "requested",
      claimedBy: ngoOne._id,
      claimedByName: ngoOne.name,
      claimedAt: new Date()
    });

    // Unrelated NGO Beta on GET /api/donations list sees preview fields only (no pickupLocation/Instructions or claimant info)
    const listForBeta = await request(app)
      .get("/api/donations")
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);
    expect(listForBeta.status).toBe(200);
    expect(listForBeta.body).toHaveLength(2);
    listForBeta.body.forEach((entry) => {
      expect(entry.title).toBeTruthy();
      expect(entry.donorName).toBe("City Diner");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(entry[field]).toBeUndefined();
      });
    });

    // Unrelated NGO Beta on GET /api/donations/:id for unclaimed available listing also sees preview only
    const availForBeta = await request(app)
      .get(`/api/donations/${availableItem._id}`)
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);
    expect(availForBeta.status).toBe(200);
    expect(availForBeta.body.title).toBe("Available Fruit Crates");
    expect(availForBeta.body.donorName).toBe("City Diner");
    SENSITIVE_FIELDS.forEach((field) => {
      expect(availForBeta.body[field]).toBeUndefined();
    });

    // Unrelated NGO Beta on Alpha's claimed listing sees preview only
    const claimedForBeta = await request(app)
      .get(`/api/donations/${claimedByOne._id}`)
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);
    expect(claimedForBeta.status).toBe(200);
    SENSITIVE_FIELDS.forEach((field) => {
      expect(claimedForBeta.body[field]).toBeUndefined();
    });

    // NGO Beta claims availableItem -> POST /claim returns full pickup details, and detail/my-requests unlock for NGO Beta
    const claimByBeta = await request(app)
      .post(`/api/donations/${availableItem._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);
    expect(claimByBeta.status).toBe(200);
    expect(claimByBeta.body.donation.pickupLocation).toBe("15 Orchard Rd");
    expect(claimByBeta.body.donation.pickupInstructions).toBe("Front desk pickup");

    const unlockedDetailForBeta = await request(app)
      .get(`/api/donations/${availableItem._id}`)
      .set("Authorization", `Bearer ${issueTestToken(ngoTwo)}`);
    expect(unlockedDetailForBeta.status).toBe(200);
    expect(unlockedDetailForBeta.body.claimedBy).toBe(ngoTwo._id);
    expect(unlockedDetailForBeta.body.pickupLocation).toBe("15 Orchard Rd");
    expect(unlockedDetailForBeta.body.pickupInstructions).toBe("Front desk pickup");

    // Claiming NGO Alpha retains full access via detail endpoint and /my-requests
    const claimedForAlpha = await request(app)
      .get(`/api/donations/${claimedByOne._id}`)
      .set("Authorization", `Bearer ${issueTestToken(ngoOne)}`);
    expect(claimedForAlpha.status).toBe(200);
    expect(claimedForAlpha.body.claimedBy).toBe(ngoOne._id);
    expect(claimedForAlpha.body.pickupLocation).toBe("15 Orchard Rd");
    expect(claimedForAlpha.body.pickupInstructions).toBe("Side kitchen door");

    const myRequestsRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", `Bearer ${issueTestToken(ngoOne)}`);
    expect(myRequestsRes.status).toBe(200);
    expect(myRequestsRes.body).toHaveLength(1);
    expect(myRequestsRes.body[0].pickupInstructions).toBe("Side kitchen door");
    expect(myRequestsRes.body[0].claimedByName).toBe("NGO Alpha");
  });

  test("5. Authenticated admin receives unredacted donation details on both GET /api/donations and GET /api/donations/:id", async () => {
    const donor = await seedUser({ name: "Metro Bistro", email: "admin_priv_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Helping Hands NGO", email: "admin_priv_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Platform Admin", email: "admin_priv_user@example.com", role: "admin" });
    const adminToken = issueTestToken(admin);

    const availableItem = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Admin Visible Available Produce",
      pickupLocation: "12 Market Annex",
      pickupInstructions: "Ring rear delivery bell",
      status: "available"
    });
    const claimedItem = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Admin Visible Claimed Meals",
      pickupLocation: "88 Service Lane",
      pickupInstructions: "Collect from cold storage B",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const listRes = await request(app)
      .get("/api/donations")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body)).toBe(true);
    expect(listRes.body).toHaveLength(2);

    const listAvailable = listRes.body.find((d) => d._id === availableItem._id);
    const listClaimed = listRes.body.find((d) => d._id === claimedItem._id);

    expect(listAvailable).toBeDefined();
    expect(listAvailable.donor).toBe(donor._id);
    expect(listAvailable.donorName).toBe("Metro Bistro");
    expect(listAvailable.pickupLocation).toBe("12 Market Annex");
    expect(listAvailable.pickupInstructions).toBe("Ring rear delivery bell");

    expect(listClaimed).toBeDefined();
    expect(listClaimed.donor).toBe(donor._id);
    expect(listClaimed.donorName).toBe("Metro Bistro");
    expect(listClaimed.pickupLocation).toBe("88 Service Lane");
    expect(listClaimed.pickupInstructions).toBe("Collect from cold storage B");
    expect(listClaimed.claimedBy).toBe(ngo._id);
    expect(listClaimed.claimedByName).toBe("Helping Hands NGO");
    expect(listClaimed.claimedAt).toBeTruthy();

    const detailAvailRes = await request(app)
      .get(`/api/donations/${availableItem._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(detailAvailRes.status).toBe(200);
    expect(detailAvailRes.body.donor).toBe(donor._id);
    expect(detailAvailRes.body.pickupLocation).toBe("12 Market Annex");
    expect(detailAvailRes.body.pickupInstructions).toBe("Ring rear delivery bell");

    const detailClaimedRes = await request(app)
      .get(`/api/donations/${claimedItem._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(detailClaimedRes.status).toBe(200);
    expect(detailClaimedRes.body.donor).toBe(donor._id);
    expect(detailClaimedRes.body.donorName).toBe("Metro Bistro");
    expect(detailClaimedRes.body.pickupLocation).toBe("88 Service Lane");
    expect(detailClaimedRes.body.pickupInstructions).toBe("Collect from cold storage B");
    expect(detailClaimedRes.body.claimedBy).toBe(ngo._id);
    expect(detailClaimedRes.body.claimedByName).toBe("Helping Hands NGO");
    expect(detailClaimedRes.body.claimedAt).toBeTruthy();
  });

  test("6. Validly signed JWT with malformed user ID is treated as unauthenticated (no CastError 500 or privacy leak)", async () => {
    const donor = await seedUser({ name: "Oak Diner", email: "malformed_id_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Valley NGO", email: "malformed_id_ngo@example.com", role: "ngo" });

    const listing = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Evening Pantry Boxes",
      pickupLocation: "77 Hidden Courtyard",
      pickupInstructions: "Dial #404 at gate",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    // Confirm mockDb emulates real Mongoose CastError if User.findById is called with a malformed id
    await expect(User.findById("not-a-valid-object-id").select("_id role")).rejects.toThrow(mongoose.Error.CastError);

    for (const badUserId of ["not-a-valid-object-id", "0123456789ab"]) {
      const signedMalformedAdminToken = jwt.sign(
        { id: badUserId, role: "admin" },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );

      const listRes = await request(app)
        .get("/api/donations")
        .set("Authorization", `Bearer ${signedMalformedAdminToken}`);

      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body)).toBe(true);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].title).toBe("Evening Pantry Boxes");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(listRes.body[0][field]).toBeUndefined();
      });

      const detailRes = await request(app)
        .get(`/api/donations/${listing._id}`)
        .set("Authorization", `Bearer ${signedMalformedAdminToken}`);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.title).toBe("Evening Pantry Boxes");
      expect(detailRes.body.donorName).toBe("Oak Diner");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(detailRes.body[field]).toBeUndefined();
      });
    }
  });

  test("7. Expired JWT and valid JWT for a deleted/nonexistent user both fall back to anonymous summary projection", async () => {
    const donor = await seedUser({ name: "Harbor Bakery", email: "exp_del_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Harbor NGO", email: "exp_del_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Harbor Admin", email: "exp_del_admin@example.com", role: "admin" });

    const listing = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Midnight Pastry Trays",
      pickupLocation: "55 Restricted Pier",
      pickupInstructions: "Call security desk ext 22",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const expiredAdminToken = jwt.sign(
      { id: admin._id, role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: -60 }
    );
    const deletedUserId = new mongoose.Types.ObjectId().toString();
    const deletedAdminToken = jwt.sign(
      { id: deletedUserId, role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    for (const token of [expiredAdminToken, deletedAdminToken]) {
      const listRes = await request(app)
        .get("/api/donations")
        .set("Authorization", `Bearer ${token}`);

      expect(listRes.status).toBe(200);
      expect(Array.isArray(listRes.body)).toBe(true);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].title).toBe("Midnight Pastry Trays");
      expect(listRes.body[0].donorName).toBe("Harbor Bakery");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(listRes.body[0][field]).toBeUndefined();
      });

      const detailRes = await request(app)
        .get(`/api/donations/${listing._id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.title).toBe("Midnight Pastry Trays");
      expect(detailRes.body.donorName).toBe("Harbor Bakery");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(detailRes.body[field]).toBeUndefined();
      });
    }
  });

  test("8. protect middleware rejects signed JWT with non-ObjectId user ID as 401 without reaching User.findById", async () => {
    const findByIdSpy = jest.spyOn(User, "findById");

    try {
      for (const badUserId of ["not-a-valid-object-id", "0123456789ab"]) {
        const signedToken = jwt.sign(
          { id: badUserId, role: "ngo" },
          process.env.JWT_SECRET,
          { expiresIn: "1h" }
        );

        const requestsRes = await request(app)
          .get("/api/donations/my-requests")
          .set("Authorization", `Bearer ${signedToken}`);
        expect(requestsRes.status).toBe(401);
        expect(requestsRes.body.message).toBe("Authentication failed. Invalid token payload");

        const createRes = await request(app)
          .post("/api/donations")
          .set("Authorization", `Bearer ${jwt.sign({ id: badUserId, role: "donor" }, process.env.JWT_SECRET, { expiresIn: "1h" })}`)
          .send({ title: "Ignored" });
        expect(createRes.status).toBe(401);
        expect(createRes.body.message).toBe("Authentication failed. Invalid token payload");

        const adminRes = await request(app)
          .get("/api/admin/stats")
          .set("Authorization", `Bearer ${jwt.sign({ id: badUserId, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1h" })}`);
        expect(adminRes.status).toBe(401);
        expect(adminRes.body.message).toBe("Authentication failed. Invalid token payload");
      }

      expect(findByIdSpy).not.toHaveBeenCalled();
    } finally {
      findByIdSpy.mockRestore();
    }
  });

  test("9. Account whose role is no longer donor does not retain private donor-owner pickup fields", async () => {
    const formerDonor = await seedUser({
      name: "Reassigned Kitchen",
      email: "former_donor@example.com",
      role: "ngo"
    });
    const otherNgo = await seedUser({
      name: "Pickup NGO",
      email: "pickup_ngo_former@example.com",
      role: "ngo"
    });

    const listing = seedDonation({
      donor: formerDonor._id,
      donorName: formerDonor.name,
      title: "Sensitive Address Loaf",
      pickupLocation: "99 Private Courtyard",
      pickupInstructions: "Gate code 9911",
      status: "requested",
      claimedBy: otherNgo._id,
      claimedByName: otherNgo.name,
      claimedAt: new Date()
    });

    const staleDonorToken = jwt.sign(
      { id: formerDonor._id, role: "donor" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const currentNgoToken = issueTestToken(formerDonor);

    for (const token of [staleDonorToken, currentNgoToken]) {
      const listRes = await request(app)
        .get("/api/donations")
        .set("Authorization", `Bearer ${token}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].title).toBe("Sensitive Address Loaf");
      expect(listRes.body[0].donorName).toBe("Reassigned Kitchen");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(listRes.body[0][field]).toBeUndefined();
      });

      const detailRes = await request(app)
        .get(`/api/donations/${listing._id}`)
        .set("Authorization", `Bearer ${token}`);

      expect(detailRes.status).toBe(200);
      expect(detailRes.body.title).toBe("Sensitive Address Loaf");
      expect(detailRes.body.donorName).toBe("Reassigned Kitchen");
      SENSITIVE_FIELDS.forEach((field) => {
        expect(detailRes.body[field]).toBeUndefined();
      });
    }
  });
});
