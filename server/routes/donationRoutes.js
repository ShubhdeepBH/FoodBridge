/**
 * FoodBridge - Donation Routes
 *
 * CA2 Syllabus Concepts Demonstrated:
 * - Express Router module
 * - RESTful route definitions (GET /, POST /, GET /:id)
 * - Middleware integration: securing state-mutating route (POST /) with JWT protect middleware
 * - Separation of routing and controller logic
 */

const express = require("express");
const router = express.Router();
const {
  getAllDonations,
  getDonationById,
  createDonation,
  claimDonation,
  getMyRequests,
  updateDonationStatus
} = require("../controllers/donationController");
const { protect, optionalProtect } = require("../middleware/authMiddleware");

// Route: GET /api/donations - Retrieve donations (Public preview; private pickup/claim fields require authorization)
router.get("/", optionalProtect, getAllDonations);

// Route: GET /api/donations/my-requests - Retrieve NGO's claimed donations (Protected, NGO only)
// Must be registered before /:id so 'my-requests' is not treated as an ObjectId param
router.get("/my-requests", protect, getMyRequests);

// Route: POST /api/donations - Create a new donation (Protected, Donor only)
router.post("/", protect, createDonation);

// Route: POST /api/donations/:id/claim - Claim an available donation (Protected, NGO only)
router.post("/:id/claim", protect, claimDonation);

// Route: PATCH /api/donations/:id/status - Update donation status (Protected: Donor owner, claiming NGO, or Admin)
router.patch("/:id/status", protect, updateDonationStatus);

// Route: GET /api/donations/:id - Retrieve a single donation by ID (Public preview; private fields require authorization)
router.get("/:id", optionalProtect, getDonationById);

module.exports = router;
