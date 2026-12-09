/**
 * FoodBridge - Admin Oversight Controller
 *
 * Provides read-only oversight endpoints for authenticated administrators:
 * - View registered users (safe fields only, never passwords/hashes/tokens)
 * - View all donations with status, donor, and claiming NGO details
 * - Retrieve live platform statistics across users and donation statuses
 */

const User = require("../models/User");
const Donation = require("../models/Donation");

/**
 * Verifies the authenticated user still exists in the database and holds 'admin' role.
 * Sends an HTTP error response and returns null if invalid.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<Object|null>}
 */
async function verifyAdminAccount(req, res) {
  if (!req.user || !req.user.id) {
    res.status(401).json({
      message: "Authentication required"
    });
    return null;
  }

  if (req.user.role !== "admin") {
    res.status(403).json({
      message: "Access forbidden. Admin privileges required"
    });
    return null;
  }

  const adminUser = await User.findById(req.user.id).select("_id role");
  if (!adminUser) {
    res.status(401).json({
      message: "User account not found. Authorization denied"
    });
    return null;
  }

  if (adminUser.role !== "admin") {
    res.status(403).json({
      message: "Access forbidden. Admin privileges required"
    });
    return null;
  }

  return adminUser;
}

/**
 * @desc    Get all registered users (safe fields only)
 * @route   GET /api/admin/users
 * @access  Private (Admin only)
 */
const getAllUsers = async (req, res) => {
  try {
    const adminUser = await verifyAdminAccount(req, res);
    if (!adminUser) return;

    const filter = {};
    if (req.query && typeof req.query.role === "string" && req.query.role.trim() !== "") {
      const normalizedRole = req.query.role.toLowerCase().trim();
      if (normalizedRole !== "all") {
        const validRoles = ["donor", "ngo", "admin"];
        if (!validRoles.includes(normalizedRole)) {
          return res.status(400).json({
            message: "Invalid role filter. Supported values: donor, ngo, admin"
          });
        }
        filter.role = normalizedRole;
      }
    }

    // Strict allowlist projection: never return passwords or internal version fields
    const users = await User.find(filter)
      .select("_id name email role phone address createdAt updatedAt")
      .sort({ createdAt: -1 });

    return res.status(200).json(users);
  } catch (error) {
    console.error("Error fetching admin users list:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve registered users. Please try again later."
    });
  }
};

/**
 * @desc    Get all donations with status, donor, and claiming NGO info
 * @route   GET /api/admin/donations
 * @access  Private (Admin only)
 */
const getAllAdminDonations = async (req, res) => {
  try {
    const adminUser = await verifyAdminAccount(req, res);
    if (!adminUser) return;

    const filter = {};
    if (req.query && typeof req.query.status === "string" && req.query.status.trim() !== "") {
      const normalizedStatus = req.query.status.toLowerCase().trim();
      if (normalizedStatus !== "all") {
        const validStatuses = ["available", "requested", "completed", "cancelled"];
        if (!validStatuses.includes(normalizedStatus)) {
          return res.status(400).json({
            message: "Invalid status filter. Supported values: available, requested, completed, cancelled"
          });
        }
        filter.status = normalizedStatus;
      }
    }

    // Populate donor & claimedBy with explicit safe fields only (no password/hashes)
    const donations = await Donation.find(filter)
      .populate("donor", "name email role")
      .populate("claimedBy", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json(donations);
  } catch (error) {
    console.error("Error fetching admin donations list:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve donations overview. Please try again later."
    });
  }
};

/**
 * @desc    Get real platform statistics across users and donations
 * @route   GET /api/admin/stats
 * @access  Private (Admin only)
 */
const getAdminStats = async (req, res) => {
  try {
    const adminUser = await verifyAdminAccount(req, res);
    if (!adminUser) return;

    const [
      totalUsers,
      donors,
      ngos,
      admins,
      totalDonations,
      availableDonations,
      requestedDonations,
      completedDonations,
      cancelledDonations
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ role: "donor" }),
      User.countDocuments({ role: "ngo" }),
      User.countDocuments({ role: "admin" }),
      Donation.countDocuments({}),
      Donation.countDocuments({ status: "available" }),
      Donation.countDocuments({ status: "requested" }),
      Donation.countDocuments({ status: "completed" }),
      Donation.countDocuments({ status: "cancelled" })
    ]);

    return res.status(200).json({
      users: {
        total: totalUsers,
        donors,
        ngos,
        admins
      },
      donations: {
        total: totalDonations,
        available: availableDonations,
        requested: requestedDonations,
        completed: completedDonations,
        cancelled: cancelledDonations
      }
    });
  } catch (error) {
    console.error("Error computing admin statistics:", error.message);
    return res.status(500).json({
      message: "Failed to compute platform statistics. Please try again later."
    });
  }
};

module.exports = {
  getAllUsers,
  getAllAdminDonations,
  getAdminStats
};
