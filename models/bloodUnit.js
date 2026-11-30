const mongoose = require("mongoose");

// ======================================================
// Constants
// ======================================================

const BLOOD_TYPES = ["A", "B", "AB", "O"];

const RH_TYPES = ["Positive", "Negative"];

const UNIT_STATUSES = [
  "Available",
  "Reserved",
  "Released",
  "Expired",
];

// ======================================================
// Blood Unit Schema
// ======================================================

const bloodUnitSchema = new mongoose.Schema(
  {
    // ABO blood type
    bloodType: {
      type: String,
      enum: {
        values: BLOOD_TYPES,
        message: `Blood type must be one of: ${BLOOD_TYPES.join(", ")}`,
      },
      required: [true, "Blood type is required"],
      uppercase: true,
      trim: true,
    },

    // Rh factor
    rh: {
      type: String,
      enum: {
        values: RH_TYPES,
        message: `Rh must be one of: ${RH_TYPES.join(", ")}`,
      },
      required: [true, "Rh is required"],
      trim: true,
    },

    // Date when the blood unit was collected
    collectionDate: {
      type: Date,
      required: [true, "Collection date is required"],
      validate: {
        validator: function (value) {
          return value <= new Date();
        },
        message:
          "Collection date cannot be in the future",
      },
    },

    // Date when the blood unit expires
    expirationDate: {
      type: Date,
      required: [true, "Expiration date is required"],
      validate: {
        validator: function (value) {
          return (
            !this.collectionDate ||
            value >= this.collectionDate
          );
        },
        message:
          "Expiration date must be after or equal to collection date",
      },
    },

    // Current status of the blood unit
    status: {
      type: String,
      enum: {
        values: UNIT_STATUSES,
        message: `Status must be one of: ${UNIT_STATUSES.join(", ")}`,
      },
      required: true,
      default: "Available",
    },

    // Admin who released the blood unit
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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

// Optimized for searching available blood units
bloodUnitSchema.index({
  bloodType: 1,
  rh: 1,
  status: 1,
});

// ======================================================
// Model
// ======================================================

const BloodUnit = mongoose.model(
  "BloodUnit",
  bloodUnitSchema
);

module.exports = BloodUnit;