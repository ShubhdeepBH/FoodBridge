/**
 * FoodBridge - Admin Oversight Routes
 *
 * All routes under /api/admin require:
 * 1. Valid JWT authentication (`protect`)
 * 2. Admin role authorization (`authorizeRoles("admin")`)
 */

const express = require("express");
const router = express.Router();
const {
  getAllUsers,
  getAllAdminDonations,
  getAdminStats
} = require("../controllers/adminController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Enforce JWT authentication and admin-only RBAC on every admin route
router.use(protect, authorizeRoles("admin"));

// Route: GET /api/admin/users - Retrieve all registered users (safe fields only)
router.get("/users", getAllUsers);

// Route: GET /api/admin/donations - Retrieve all donations with optional status filter
router.get("/donations", getAllAdminDonations);

// Route: GET /api/admin/stats - Retrieve live platform statistics
router.get("/stats", getAdminStats);

module.exports = router;
