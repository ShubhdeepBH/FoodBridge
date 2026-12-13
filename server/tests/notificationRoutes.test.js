/**
 * Notification API Integration Tests (/api/notifications/*)
 * Covers authentication, strict user ownership, admin isolation, route order (/read-all vs /:id/read),
 * unread counts, read updates, and automatic donation lifecycle notifications.
 * Uses isolated in-memory Mongoose mocks; never connects to MongoDB Atlas.
 */

const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");
const Notification = require("../models/Notification");
const { createDonationNotification } = require("../controllers/notificationController");
const { seedUser, seedDonation, issueTestToken, getDbSnapshot } = require("./helpers/mockDb");

describe("Notification API — /api/notifications", () => {
  test("1. Rejects unauthenticated and malformed-token requests across all notification routes", async () => {
    const sampleId = new mongoose.Types.ObjectId().toString();

    const getListRes = await request(app).get("/api/notifications");
    expect(getListRes.status).toBe(401);

    const getUnreadRes = await request(app).get("/api/notifications/unread-count");
    expect(getUnreadRes.status).toBe(401);

    const patchAllRes = await request(app).patch("/api/notifications/read-all");
    expect(patchAllRes.status).toBe(401);

    const patchOneRes = await request(app).patch(`/api/notifications/${sampleId}/read`);
    expect(patchOneRes.status).toBe(401);

    const malformedRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(malformedRes.status).toBe(401);
  });

  test("2. Strictly scopes GET /api/notifications and /unread-count to the authenticated user (including admins)", async () => {
    const donor = await seedUser({ name: "Donor Owner", email: "notif_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "NGO User", email: "notif_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Admin User", email: "notif_admin@example.com", role: "admin" });
    const donId = new mongoose.Types.ObjectId().toString();

    await Notification.create({
      recipient: donor._id,
      relatedDonation: donId,
      type: "donation_claimed",
      message: "Unread donor notification 1",
      read: false,
      dedupeKey: `${donor._id}_${donId}_donation_claimed`
    });
    await Notification.create({
      recipient: donor._id,
      relatedDonation: donId,
      type: "donation_completed",
      message: "Read donor notification 2",
      read: true,
      dedupeKey: `${donor._id}_${donId}_donation_completed`
    });
    await Notification.create({
      recipient: ngo._id,
      relatedDonation: donId,
      type: "donation_cancelled",
      message: "Unread NGO notification",
      read: false,
      dedupeKey: `${ngo._id}_${donId}_donation_cancelled`
    });
    await Notification.create({
      recipient: admin._id,
      relatedDonation: null,
      type: "donation_claimed",
      message: "Admin own notification",
      read: false
    });

    const donorList = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorList.status).toBe(200);
    expect(Array.isArray(donorList.body)).toBe(true);
    expect(donorList.body).toHaveLength(2);
    expect(donorList.body.every((n) => n.recipient === donor._id)).toBe(true);

    const donorUnread = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorUnread.status).toBe(200);
    expect(donorUnread.body).toEqual({ unreadCount: 1 });

    const ngoUnread = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(ngoUnread.status).toBe(200);
    expect(ngoUnread.body).toEqual({ unreadCount: 1 });

    // Admin sees only admin's own notification, never donor's or NGO's
    const adminList = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body).toHaveLength(1);
    expect(adminList.body[0].recipient).toBe(admin._id);
    expect(adminList.body[0].message).toBe("Admin own notification");
  });

  test("3. Enforces ownership on PATCH /:id/read (rejects invalid IDs, missing records, other users, and admins)", async () => {
    const donor = await seedUser({ name: "Donor Owner", email: "patch_donor@example.com", role: "donor" });
    const otherNgo = await seedUser({ name: "Other NGO", email: "patch_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Admin User", email: "patch_admin@example.com", role: "admin" });

    const notif = await Notification.create({
      recipient: donor._id,
      relatedDonation: null,
      type: "donation_claimed",
      message: "Donor pickup notification",
      read: false
    });

    // Invalid ObjectId
    const badIdRes = await request(app)
      .patch("/api/notifications/invalid-id/read")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(badIdRes.status).toBe(400);
    expect(badIdRes.body.message).toBe("Invalid notification ID format");

    // Nonexistent valid ObjectId
    const missingRes = await request(app)
      .patch(`/api/notifications/${new mongoose.Types.ObjectId()}/read`)
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.message).toBe("Notification not found");

    // Another NGO cannot mark donor's notification read
    const otherRes = await request(app)
      .patch(`/api/notifications/${notif._id}/read`)
      .set("Authorization", `Bearer ${issueTestToken(otherNgo)}`);
    expect(otherRes.status).toBe(403);

    // Admin also cannot read/modify another user's notification
    const adminRes = await request(app)
      .patch(`/api/notifications/${notif._id}/read`)
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.message).toMatch(/only update your own notifications/i);

    const stillUnread = getDbSnapshot().notifications.find((n) => n._id === notif._id);
    expect(stillUnread.read).toBe(false);

    // Actual recipient can mark as read
    const ownerRes = await request(app)
      .patch(`/api/notifications/${notif._id}/read`)
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.message).toBe("Notification marked as read");
    expect(ownerRes.body.notification.read).toBe(true);
  });

  test("4. Route order matches PATCH /read-all explicitly and marks only the caller's unread notifications", async () => {
    const donor = await seedUser({ name: "Donor Bulk", email: "bulk_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "NGO Bulk", email: "bulk_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Admin Bulk", email: "bulk_admin@example.com", role: "admin" });

    await Notification.create({ recipient: donor._id, type: "donation_claimed", message: "Donor unread A", read: false });
    await Notification.create({ recipient: donor._id, type: "donation_completed", message: "Donor unread B", read: false });
    await Notification.create({ recipient: ngo._id, type: "donation_cancelled", message: "NGO unread C", read: false });
    await Notification.create({ recipient: admin._id, type: "donation_claimed", message: "Admin unread D", read: false });

    // Must match /read-all (200 OK), NOT /:id/read (400 Invalid notification ID format)
    const readAllRes = await request(app)
      .patch("/api/notifications/read-all")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);

    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body).toEqual({
      message: "All notifications marked as read",
      modifiedCount: 2
    });

    const donorUnreadAfter = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorUnreadAfter.body.unreadCount).toBe(0);

    // Other users' notifications must remain unread
    const ngoUnreadAfter = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(ngoUnreadAfter.body.unreadCount).toBe(1);

    const adminUnreadAfter = await request(app)
      .get("/api/notifications/unread-count")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(adminUnreadAfter.body.unreadCount).toBe(1);
  });

  test("5. Lifecycle events generate deduplicated notifications only for non-acting relevant parties", async () => {
    const donor = await seedUser({ name: "Harvest Donor", email: "lifecycle_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Rescue NGO", email: "lifecycle_ngo@example.com", role: "ngo" });
    const admin = await seedUser({ name: "Observer Admin", email: "lifecycle_admin@example.com", role: "admin" });
    const donation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Fresh Bakery Boxes",
      status: "available"
    });

    // NGO claims -> donor notified, NGO NOT notified
    const claimRes = await request(app)
      .post(`/api/donations/${donation._id}/claim`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(claimRes.status).toBe(200);

    // NGO completes -> donor notified, NGO NOT notified
    const completeRes = await request(app)
      .patch(`/api/donations/${donation._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`)
      .send({ status: "completed" });
    expect(completeRes.status).toBe(200);

    const donorFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorFeed.status).toBe(200);
    expect(donorFeed.body).toHaveLength(2);
    expect(donorFeed.body.map((n) => n.type).sort()).toEqual(["donation_claimed", "donation_completed"]);

    const ngoFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(ngoFeed.status).toBe(200);
    expect(ngoFeed.body).toHaveLength(0);

    const adminFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(admin)}`);
    expect(adminFeed.status).toBe(200);
    expect(adminFeed.body).toHaveLength(0);
  });

  test("6. Cancellation events notify only the non-acting party and duplicate lifecycle events are suppressed", async () => {
    const donor = await seedUser({ name: "Oak Donor", email: "cancel_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "City Relief NGO", email: "cancel_ngo@example.com", role: "ngo" });

    // Case A: Claiming NGO cancels -> donor notified, NGO NOT notified
    const ngoCancelsItem = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Evening Veg Crates",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const ngoCancelRes = await request(app)
      .patch(`/api/donations/${ngoCancelsItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`)
      .send({ status: "cancelled" });
    expect(ngoCancelRes.status).toBe(200);

    // Case B: Donor cancels an already-claimed donation -> claiming NGO notified, donor NOT notified
    const donorCancelsItem = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Morning Soup Kettle",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const donorCancelRes = await request(app)
      .patch(`/api/donations/${donorCancelsItem._id}/status`)
      .set("Authorization", `Bearer ${issueTestToken(donor)}`)
      .send({ status: "cancelled" });
    expect(donorCancelRes.status).toBe(200);

    // Duplicate suppression for the same (recipient, relatedDonation, type)
    const duplicate = await createDonationNotification({
      recipient: donor._id,
      relatedDonation: ngoCancelsItem._id,
      type: "donation_cancelled",
      message: "Duplicate cancellation alert"
    });
    expect(duplicate).toBeNull();

    const donorFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(donor)}`);
    expect(donorFeed.status).toBe(200);
    expect(donorFeed.body).toHaveLength(1);
    expect(donorFeed.body[0].type).toBe("donation_cancelled");
    expect(donorFeed.body[0].relatedDonation).toBe(ngoCancelsItem._id);
    expect(donorFeed.body[0].message).toContain("City Relief NGO cancelled");
    expect(donorFeed.body[0].message).toContain("Evening Veg Crates");

    const ngoFeed = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${issueTestToken(ngo)}`);
    expect(ngoFeed.status).toBe(200);
    expect(ngoFeed.body).toHaveLength(1);
    expect(ngoFeed.body[0].type).toBe("donation_cancelled");
    expect(ngoFeed.body[0].relatedDonation).toBe(donorCancelsItem._id);
    expect(ngoFeed.body[0].message).toContain("Morning Soup Kettle");
    expect(ngoFeed.body[0].message).toContain("cancelled");
  });

  test("7. Donation status update still succeeds cleanly when notification persistence fails", async () => {
    const donor = await seedUser({ name: "Isolate Donor", email: "isolate_donor@example.com", role: "donor" });
    const ngo = await seedUser({ name: "Isolate NGO", email: "isolate_ngo@example.com", role: "ngo" });
    const donation = seedDonation({
      donor: donor._id,
      donorName: donor.name,
      title: "Fresh Fruit Trays",
      status: "requested",
      claimedBy: ngo._id,
      claimedByName: ngo.name,
      claimedAt: new Date()
    });

    const createSpy = jest
      .spyOn(Notification, "create")
      .mockRejectedValueOnce(new Error("Simulated notification write failure"));
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    try {
      const completeRes = await request(app)
        .patch(`/api/donations/${donation._id}/status`)
        .set("Authorization", `Bearer ${issueTestToken(ngo)}`)
        .send({ status: "completed" });

      expect(completeRes.status).toBe(200);
      expect(completeRes.body.message).toBe("Donation status updated successfully");
      expect(completeRes.body.donation.status).toBe("completed");
      expect(createSpy).toHaveBeenCalledTimes(1);

      const snapshot = getDbSnapshot();
      const storedDonation = snapshot.donations.find((d) => d._id === donation._id);
      expect(storedDonation.status).toBe("completed");
      expect(snapshot.notifications).toHaveLength(0);
    } finally {
      createSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });
});
