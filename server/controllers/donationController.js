/**
 * FoodBridge - Donation Controller
 *
 * CA2 Syllabus Concepts Demonstrated:
 * - Express controller request handlers (req, res)
 * - Asynchronous operations with async/await and try/catch
 * - Mongoose database queries (Donation.find, Donation.findById, donation.save, User.findById)
 * - Role-Based Access Control (RBAC): enforcing donor-only write permissions (403 Forbidden)
 * - Identity derivation from authenticated token (req.user.id) and database verification (401 Unauthorized)
 * - Tamper resistance: ignoring client-supplied status, donor ID, and donor name
 * - Input validation using mongoose.isValidObjectId() and Mongoose schema validation
 * - Standard REST HTTP status codes (200 OK, 201 Created, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 500 Internal Server Error)
 * - Safe error handling avoiding stack trace or credential leakage
 */

const mongoose = require("mongoose");
const Donation = require("../models/Donation");
const User = require("../models/User");
const { createDonationNotification } = require("./notificationController");

/**
 * Resolves the verified caller from MongoDB when optionalProtect attached req.user.
 * @param {import('express').Request} req
 * @returns {Promise<{id: string, role: string}|null>}
 */
async function resolveVerifiedCaller(req) {
  if (!req.user || typeof req.user.id !== "string") {
    return null;
  }
  const cleanId = req.user.id.trim();
  if (!cleanId || !mongoose.isObjectIdOrHexString(cleanId)) {
    return null;
  }
  const user = await User.findById(cleanId).select("_id role");
  if (!user) {
    return null;
  }
  return {
    id: String(user._id),
    role: user.role
  };
}

/**
 * Projects a donation record according to caller authorization so anonymous callers
 * and unauthorized users never receive pickup instructions, exact addresses, or claimant identity.
 *
 * @param {Object} doc
 * @param {{id: string, role: string}|null} caller
 * @returns {Object}
 */
function serializeDonationForCaller(doc, caller) {
  const raw = (doc && typeof doc.toObject === "function") ? doc.toObject() : { ...doc };

  const isAdmin = Boolean(caller && caller.role === "admin");
  const isDonorOwner = Boolean(caller && caller.role === "donor" && raw.donor && String(raw.donor) === caller.id);
  const isClaimingNgo = Boolean(caller && caller.role === "ngo" && raw.claimedBy && String(raw.claimedBy) === caller.id);

  if (isAdmin || isDonorOwner || isClaimingNgo) {
    return raw;
  }

  const publicFields = {
    _id: raw._id,
    title: raw.title,
    category: raw.category,
    quantity: raw.quantity,
    expiry: raw.expiry,
    description: raw.description,
    status: raw.status,
    donorName: raw.donorName,
    imageUrl: raw.imageUrl,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
  if (raw.id !== undefined) {
    publicFields.id = raw.id;
  }

  return publicFields;
}

/**
 * @desc    Get all donations (public summary for guests; scoped operational details for authorized users)
 * @route   GET /api/donations
 * @access  Public
 */
const getAllDonations = async (req, res) => {
  try {
    const caller = await resolveVerifiedCaller(req);

    // Retrieve all donations from MongoDB, sorted by newest first
    const donations = await Donation.find().sort({ createdAt: -1 });
    const sanitized = donations.map((doc) => serializeDonationForCaller(doc, caller));

    return res.status(200).json(sanitized);
  } catch (error) {
    console.error("Error fetching donations:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve donations. Please try again later."
    });
  }
};

/**
 * @desc    Get a single donation by ID (public preview for guests; full details only when authorized)
 * @route   GET /api/donations/:id
 * @access  Public
 */
const getDonationById = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate that the param is a syntactically valid 24-char hex MongoDB ObjectId
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid donation ID format"
      });
    }

    const caller = await resolveVerifiedCaller(req);

    // Query database for matching document
    const donation = await Donation.findById(id);

    // If no document exists with this ID, return 404
    if (!donation) {
      return res.status(404).json({
        message: "Donation not found"
      });
    }

    // Return caller-scoped donation projection with HTTP 200
    return res.status(200).json(serializeDonationForCaller(donation, caller));
  } catch (error) {
    console.error(`Error fetching donation ${req.params.id}:`, error.message);
    return res.status(500).json({
      message: "Failed to retrieve donation. Please try again later."
    });
  }
};

/**
 * @desc    Create a new donation
 * @route   POST /api/donations
 * @access  Private (Authenticated donors only)
 */
const createDonation = async (req, res) => {
  try {
    // 1. Role Authorization: Only authenticated users with role 'donor' can create listings
    if (req.user.role !== "donor") {
      return res.status(403).json({
        message: "Access forbidden. Only donors can create donations"
      });
    }

    // 2. Guard against missing, null, array, or non-object request body
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid request body. A JSON object is required"
      });
    }

    // 3. User Existence & Live Role Verification: Ensure authenticated user still exists and holds 'donor' role
    const user = await User.findById(req.user.id).select("name role");
    if (!user) {
      return res.status(401).json({
        message: "User account not found. Authorization denied"
      });
    }

    if (user.role !== "donor") {
      return res.status(403).json({
        message: "Access forbidden. Only donors can create donations"
      });
    }

    // 4. Extract only allowed client fields (client-supplied donor, donorName, and status are discarded)
    const {
      title,
      category,
      quantity,
      expiry,
      description,
      pickupLocation,
      pickupInstructions,
      imageUrl
    } = req.body;

    // 5. Instantiate new donation document using authenticated identity and default status
    const donation = new Donation({
      title,
      category,
      quantity,
      expiry,
      description,
      pickupLocation,
      pickupInstructions,
      imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
      donor: req.user.id,
      donorName: user.name,
      status: "available"
    });

    // 6. Save to database (triggers Mongoose schema validation)
    const savedDonation = await donation.save();

    // 7. Return HTTP 201 Created with saved record
    return res.status(201).json(savedDonation);
  } catch (error) {
    // Mongoose schema validation error (missing required fields, enum mismatch, maxlength exceeded)
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((val) => val.message);
      return res.status(400).json({
        message: "Validation failed",
        errors: messages
      });
    }

    // Mongoose cast error (e.g. malformed Date)
    if (error.name === "CastError") {
      return res.status(400).json({
        message: `Invalid value for field '${error.path}'`
      });
    }

    console.error("Error creating donation:", error.message);
    return res.status(500).json({
      message: "Failed to create donation. Please try again later."
    });
  }
};

/**
 * @desc    Claim an available donation (atomic update prevents double-claiming)
 * @route   POST /api/donations/:id/claim
 * @access  Private (Authenticated NGOs only)
 */
const claimDonation = async (req, res) => {
  try {
    // 1. Role Authorization: Only NGO accounts can claim donations
    if (!req.user || req.user.role !== "ngo") {
      return res.status(403).json({
        message: "Access forbidden. Only NGOs can claim donations"
      });
    }

    const { id } = req.params;

    // 2. Validate MongoDB ObjectId format
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid donation ID format"
      });
    }

    // 3. Verify authenticated NGO account still exists and retrieve safe organization name
    const ngoUser = await User.findById(req.user.id).select("name role");
    if (!ngoUser) {
      return res.status(401).json({
        message: "User account not found. Authorization denied"
      });
    }

    if (ngoUser.role !== "ngo") {
      return res.status(403).json({
        message: "Access forbidden. Only NGOs can claim donations"
      });
    }

    // 4. Atomically transition donation from 'available' -> 'requested' only when expiry is in the future
    const now = new Date();
    const updatedDonation = await Donation.findOneAndUpdate(
      { _id: id, status: "available", expiry: { $gt: now } },
      {
        $set: {
          status: "requested",
          claimedBy: ngoUser._id,
          claimedByName: ngoUser.name,
          claimedAt: now
        }
      },
      { new: true, runValidators: true }
    );

    // 5. Distinguish missing record (404), non-available status (409), invalid expiry (400), and expired listing (409)
    if (!updatedDonation) {
      const existing = await Donation.findById(id).select("status expiry");
      if (!existing) {
        return res.status(404).json({
          message: "Donation not found"
        });
      }
      if (existing.status !== "available") {
        return res.status(409).json({
          message: `Donation cannot be claimed because it is already ${existing.status}`
        });
      }
      const expiryDate = existing.expiry ? new Date(existing.expiry) : null;
      if (!expiryDate || Number.isNaN(expiryDate.getTime())) {
        return res.status(400).json({
          message: "Donation cannot be claimed because its expiry date is invalid"
        });
      }
      if (expiryDate <= now) {
        return res.status(409).json({
          message: "Donation cannot be claimed because it has expired"
        });
      }
      return res.status(409).json({
        message: "Donation could not be claimed. Please refresh and try again."
      });
    }

    // 6. Notify donor (never notify the claiming NGO who performed the action; isolate notification failures)
    if (updatedDonation.donor && String(updatedDonation.donor) !== String(ngoUser._id)) {
      try {
        await createDonationNotification({
          recipient: updatedDonation.donor,
          relatedDonation: updatedDonation._id,
          type: "donation_claimed",
          message: `${ngoUser.name} claimed your donation "${updatedDonation.title}".`
        });
      } catch (notifyError) {
        console.error(`Notification dispatch failed after claiming donation ${updatedDonation._id}:`, notifyError.message || notifyError);
      }
    }

    return res.status(200).json({
      message: "Donation claimed successfully",
      donation: updatedDonation
    });
  } catch (error) {
    console.error(`Error claiming donation ${req.params.id}:`, error.message);
    return res.status(500).json({
      message: "Failed to claim donation. Please try again later."
    });
  }
};

/**
 * @desc    Get donations claimed by the logged-in NGO
 * @route   GET /api/donations/my-requests
 * @access  Private (Authenticated NGOs only)
 */
const getMyRequests = async (req, res) => {
  try {
    // 1. Role Authorization: Only NGO accounts have request history
    if (!req.user || req.user.role !== "ngo") {
      return res.status(403).json({
        message: "Access forbidden. Only NGOs can view claimed requests"
      });
    }

    // 2. Verify authenticated user still exists and holds 'ngo' role
    const ngoUser = await User.findById(req.user.id).select("_id role");
    if (!ngoUser) {
      return res.status(401).json({
        message: "User account not found. Authorization denied"
      });
    }

    if (ngoUser.role !== "ngo") {
      return res.status(403).json({
        message: "Access forbidden. Only NGOs can view claimed requests"
      });
    }

    // 3. Query donations claimed by this NGO, most recently claimed first
    const requests = await Donation.find({ claimedBy: ngoUser._id })
      .sort({ claimedAt: -1, updatedAt: -1 });

    return res.status(200).json(requests);
  } catch (error) {
    console.error("Error fetching NGO requests:", error.message);
    return res.status(500).json({
      message: "Failed to retrieve your requests. Please try again later."
    });
  }
};

/**
 * @desc    Update donation status (completed or cancelled) with strict RBAC and transition checks
 * @route   PATCH /api/donations/:id/status
 * @access  Private (Donor owner, claiming NGO, or Admin)
 */
const updateDonationStatus = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Validate MongoDB ObjectId format
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid donation ID format"
      });
    }

    // 2. Validate JSON body & target status
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid request body. A JSON object is required"
      });
    }

    const { status } = req.body;
    if (!status || typeof status !== "string" || !status.trim()) {
      return res.status(400).json({
        message: "Target status is required"
      });
    }

    const targetStatus = status.toLowerCase().trim();
    const allowedTargetStatuses = ["completed", "cancelled"];
    if (!allowedTargetStatuses.includes(targetStatus)) {
      return res.status(400).json({
        message: "Invalid status value. Supported status updates: completed, cancelled"
      });
    }

    // 3. Verify authenticated user still exists
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        message: "Authentication required"
      });
    }

    const actingUser = await User.findById(req.user.id).select("_id role");
    if (!actingUser) {
      return res.status(401).json({
        message: "User account not found. Authorization denied"
      });
    }

    // 4. Find existing donation
    const donation = await Donation.findById(id);
    if (!donation) {
      return res.status(404).json({
        message: "Donation not found"
      });
    }

    // 5. Enforce ownership & role permissions
    const isDonorOwner = actingUser.role === "donor" && String(donation.donor) === String(actingUser._id);
    const isClaimingNgo = actingUser.role === "ngo" && donation.claimedBy && String(donation.claimedBy) === String(actingUser._id);
    const isAdmin = actingUser.role === "admin";

    if (!isDonorOwner && !isClaimingNgo && !isAdmin) {
      return res.status(403).json({
        message: "Access forbidden. You are not authorized to update this donation's status"
      });
    }

    // 6. Enforce valid status lifecycle transitions
    if (donation.status === "completed" || donation.status === "cancelled") {
      return res.status(400).json({
        message: `Cannot update status because donation is already ${donation.status}`
      });
    }

    if (donation.status === "available" && targetStatus === "completed") {
      return res.status(400).json({
        message: "An available donation must be claimed before it can be marked completed"
      });
    }

    // 7. Apply atomic conditional status update
    const updateFields = { status: targetStatus };
    if (targetStatus === "completed") {
      updateFields.completedAt = new Date();
    } else if (targetStatus === "cancelled") {
      updateFields.cancelledAt = new Date();
    }

    const updatedDonation = await Donation.findOneAndUpdate(
      { _id: id, status: donation.status },
      { $set: updateFields },
      { new: true, runValidators: true }
    );

    if (!updatedDonation) {
      return res.status(409).json({
        message: "Donation status was modified concurrently. Please refresh and try again."
      });
    }

    // 8. Notify other relevant party (never notify the acting user; isolate notification failures)
    try {
      const recipients = [];
      if (updatedDonation.donor && String(updatedDonation.donor) !== String(actingUser._id)) {
        recipients.push(updatedDonation.donor);
      }
      if (updatedDonation.claimedBy && String(updatedDonation.claimedBy) !== String(actingUser._id)) {
        if (!recipients.some((r) => String(r) === String(updatedDonation.claimedBy))) {
          recipients.push(updatedDonation.claimedBy);
        }
      }

      if (recipients.length > 0) {
        const notifType = targetStatus === "completed" ? "donation_completed" : "donation_cancelled";
        const notifMessage = targetStatus === "completed"
          ? `Donation "${updatedDonation.title}" has been marked as completed.`
          : (isClaimingNgo
            ? `${updatedDonation.claimedByName || "The NGO"} cancelled the pickup request for "${updatedDonation.title}".`
            : `Donation "${updatedDonation.title}" has been cancelled.`);

        await Promise.allSettled(
          recipients.map((recipientId) =>
            createDonationNotification({
              recipient: recipientId,
              relatedDonation: updatedDonation._id,
              type: notifType,
              message: notifMessage
            })
          )
        );
      }
    } catch (notifyError) {
      console.error(`Notification dispatch failed after status update for donation ${updatedDonation._id}:`, notifyError.message || notifyError);
    }

    return res.status(200).json({
      message: "Donation status updated successfully",
      donation: updatedDonation
    });
  } catch (error) {
    console.error(`Error updating status for donation ${req.params.id}:`, error.message);
    return res.status(500).json({
      message: "Failed to update donation status. Please try again later."
    });
  }
};

module.exports = {
  getAllDonations,
  getDonationById,
  createDonation,
  claimDonation,
  getMyRequests,
  updateDonationStatus
};
