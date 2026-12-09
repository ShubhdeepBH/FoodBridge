/**
 * FoodBridge - Notification Mongoose Model
 *
 * Stores user-specific notifications triggered by donation claiming and status transitions.
 * Includes a sparse unique deduplication key to prevent duplicate notifications.
 */

const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    // Recipient user who owns and can view/update this notification
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Recipient user reference is required"],
      index: true
    },

    // Related food donation (optional, used for deep-linking to donation-details.html)
    relatedDonation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Donation",
      default: null
    },

    // Notification event type
    type: {
      type: String,
      required: [true, "Notification type is required"],
      enum: {
        values: ["donation_claimed", "donation_completed", "donation_cancelled"],
        message: "{VALUE} is not a supported notification type"
      },
      trim: true
    },

    // Human-readable notification message
    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxlength: [300, "Notification message cannot exceed 300 characters"]
    },

    // Read status flag
    read: {
      type: Boolean,
      default: false
    },

    // Deduplication key (${recipient}_${relatedDonation}_${type}) to prevent accidental duplicates
    dedupeKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true
    }
  },
  {
    timestamps: true
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, read: 1 });

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;
