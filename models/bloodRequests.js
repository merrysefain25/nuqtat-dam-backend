const mongoose = require("mongoose");

const BLOOD_TYPES = ["A", "B", "AB", "O"];
const RH_TYPES = ["Positive", "Negative"];
const URGENCY_TYPES = ["normal", "emergency"];

const REQUEST_STATUSES = [
  "pending",
  "matched",
  "completed",
  "cancelled",
];

const bloodRequestSchema = new mongoose.Schema(
  {
    // User who created the blood request
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Requested blood group
    bloodType: {
      type: String,
      enum: {
        values: BLOOD_TYPES,
        message: "Invalid blood type",
      },
      required: true,
      uppercase: true,
      trim: true,
    },

    // Requested Rh factor
    rh: {
      type: String,
      enum: {
        values: RH_TYPES,
        message: "Rh must be Positive or Negative",
      },
      required: true,
      trim: true,
    },

    // Request priority
    urgency: {
      type: String,
      enum: {
        values: URGENCY_TYPES,
        message: "Urgency must be normal or emergency",
      },
      default: "normal",
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    // Current request state
    status: {
      type: String,
      enum: {
        values: REQUEST_STATUSES,
        message:
          "Status must be pending, matched, completed or cancelled",
      },
      default: "pending",
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ======================================================
// Indexes
// ======================================================

// User's requests ordered by newest first
bloodRequestSchema.index({
  userId: 1,
  createdAt: -1,
});

// Pending/emergency requests ordered by creation date
bloodRequestSchema.index({
  status: 1,
  urgency: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "BloodRequest",
  bloodRequestSchema
);