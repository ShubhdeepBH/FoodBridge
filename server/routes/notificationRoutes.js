/**
 * FoodBridge - Notification Routes
 *
 * All routes require valid JWT authentication (`protect`).
 * Users (regardless of role, including admins) can only read and update their own notifications.
 */

const express = require("express");
const router = express.Router();
const {
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
} = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

router.use(protect);

// Route: GET /api/notifications - Retrieve current user's notifications
router.get("/", getMyNotifications);

// Route: GET /api/notifications/unread-count - Retrieve unread count for current user
router.get("/unread-count", getUnreadNotificationCount);

// Route: PATCH /api/notifications/read-all - Mark all current user's notifications as read
// Registered before /:id/read so 'read-all' is matched explicitly
router.patch("/read-all", markAllNotificationsAsRead);

// Route: PATCH /api/notifications/:id/read - Mark one owned notification as read
router.patch("/:id/read", markNotificationAsRead);

module.exports = router;
