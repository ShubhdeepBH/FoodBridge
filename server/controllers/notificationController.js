/**
 * FoodBridge - Notification Controller
 *
 * Manages user-scoped notifications:
 * - Retrieving only the authenticated user's notifications
 * - Counting unread notifications for the authenticated user
 * - Marking a single owned notification or all owned notifications as read
 * - Helper for deduplicated automatic notifications on donation lifecycle events
 */

const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const User = require("../models/User");

/**
 * Safely creates a deduplicated notification without throwing to callers.
 * Prevents duplicate notifications for the same (recipient, relatedDonation, type) event.
 *
 * @param {Object} params
 * @param {string|import('mongoose').Types.ObjectId} params.recipient
 * @param {string|import('mongoose').Types.ObjectId|null} [params.relatedDonation]
 * @param {string} params.type
 * @param {string} params.message
 * @returns {Promise<Object|null>}
 */
async function createDonationNotification({ recipient, relatedDonation = null, type, message }) {
  try {
    if (!recipient || !type || !message) {
      return null;
    }

    const recipientStr = String(recipient);
    const donationStr = relatedDonation ? String(relatedDonation) : "";
    const dedupeKey = donationStr ? `${recipientStr}_${donationStr}_${type}` : undefined;
    const trimmedMessage = String(message).trim();
    const safeMessage = trimmedMessage.length > 300 ? `${trimmedMessage.slice(0, 297)}...` : trimmedMessage;

    if (dedupeKey) {
      const existing = await Notification.findOne({ dedupeKey }).select("_id");
      if (existing) {
        return null;
      }
    }

    const notification = await Notification.create({
      recipient,
      relatedDonation: relatedDonation || null,
      type,
      message: safeMessage,
      read: false,
      ...(dedupeKey ? { dedupeKey } : {})
    });

    return notification;
  } catch (error) {
    // Gracefully ignore duplicate key race errors (MongoDB E11000)
    if (error && error.code === 11000) {
      return null;
    }
    console.error("Failed to create notification:", error.message || error);
    return null;
  }
}

/**
 * Verifies the authenticated user exists in MongoDB.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<Object|null>}
 */
async function verifyAuthenticatedUser(req, res) {
  if (!req.user || !req.user.id) {
    res.status(401).json({
      message: "Authentication required"
    });
    return null;
  }

  const user = await User.findById(req.user.id).select("_id role");
  if (!user) {
    res.status(401).json({
      message: "User account not found. Authorization denied"
    });
    return null;
  }

  return user;
}

/**
 * @desc    Get current authenticated user's notifications
 * @route   GET /api/notifications
 * @access  Private (Owner only; admins cannot access other users' notifications)
 */
const getMyNotifications = async (req, res) => {
  try {
    const user = await verifyAuthenticatedUser(req, res);
    if (!user) return;

    const notifications = await Notification.find({ recipient: user._id })
      .select("_id recipient relatedDonation type message read createdAt updatedAt")
      .sort({ createdAt: -1 });

    return res.status(200).json(notifications);
  } catch (error) {
    console.error("Error fetching notifications:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve notifications. Please try again later."
    });
  }
};

/**
 * @desc    Get unread notifications count for current authenticated user
 * @route   GET /api/notifications/unread-count
 * @access  Private (Owner only)
 */
const getUnreadNotificationCount = async (req, res) => {
  try {
    const user = await verifyAuthenticatedUser(req, res);
    if (!user) return;

    const unreadCount = await Notification.countDocuments({
      recipient: user._id,
      read: false
    });

    return res.status(200).json({ unreadCount });
  } catch (error) {
    console.error("Error counting unread notifications:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve unread notification count. Please try again later."
    });
  }
};

/**
 * @desc    Mark a single notification as read (strictly owned by current user)
 * @route   PATCH /api/notifications/:id/read
 * @access  Private (Owner only; admin cannot mark another user's notification)
 */
const markNotificationAsRead = async (req, res) => {
  try {
    const user = await verifyAuthenticatedUser(req, res);
    if (!user) return;

    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid notification ID format"
      });
    }

    const existing = await Notification.findById(id).select("_id recipient read");
    if (!existing) {
      return res.status(404).json({
        message: "Notification not found"
      });
    }

    // Strict ownership enforcement (even admins cannot access/update another user's notifications)
    if (String(existing.recipient) !== String(user._id)) {
      return res.status(403).json({
        message: "Access forbidden. You can only update your own notifications"
      });
    }

    const updated = await Notification.findOneAndUpdate(
      { _id: id, recipient: user._id },
      { $set: { read: true } },
      { new: true }
    ).select("_id recipient relatedDonation type message read createdAt updatedAt");

    return res.status(200).json({
      message: "Notification marked as read",
      notification: updated
    });
  } catch (error) {
    console.error(`Error marking notification ${req.params.id} as read:`, error.message);
    return res.status(500).json({
      message: "Failed to update notification. Please try again later."
    });
  }
};

/**
 * @desc    Mark all notifications for the current authenticated user as read
 * @route   PATCH /api/notifications/read-all
 * @access  Private (Owner only)
 */
const markAllNotificationsAsRead = async (req, res) => {
  try {
    const user = await verifyAuthenticatedUser(req, res);
    if (!user) return;

    const result = await Notification.updateMany(
      { recipient: user._id, read: false },
      { $set: { read: true } }
    );

    const modifiedCount = (result && typeof result.modifiedCount === "number")
      ? result.modifiedCount
      : 0;

    return res.status(200).json({
      message: "All notifications marked as read",
      modifiedCount
    });
  } catch (error) {
    console.error("Error marking all notifications as read:", error.message);
    return res.status(500).json({
      message: "Failed to mark notifications as read. Please try again later."
    });
  }
};

module.exports = {
  createDonationNotification,
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
};
