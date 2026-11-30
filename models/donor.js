const mongoose = require("mongoose");

// ======================================================
// Constants
// ======================================================

const BLOOD_TYPES = ["A", "B", "AB", "O"];

const RH_TYPES = ["Positive", "Negative"];

const ELIGIBILITY_STATUS = [
  "Eligible",
  "Deferred",
];

const AVAILABILITY_STATUS = [
  "Available",
  "Unavailable",
];

// ======================================================
// Donor Schema
// ======================================================

const donorSchema = new mongoose.Schema(
  {
    // User associated with this donor profile
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
      unique: true,
    },

    // Donor ABO blood type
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

    // Donor Rh factor
    rh: {
      type: String,
      enum: {
        values: RH_TYPES,
        message: `Rh must be one of: ${RH_TYPES.join(", ")}`,
      },
      required: [true, "Rh is required"],
      trim: true,
    },

    // Date of the donor's last donation
    lastDonationDate: {
      type: Date,
      default: null,

      validate: {
        validator: function (date) {
          if (!date) {
            return true;
          }

          return date <= new Date();
        },
        message:
          "Last donation date cannot be in the future",
      },
    },

    // Medical eligibility to donate
    eligibilityStatus: {
      type: String,
      enum: {
        values: ELIGIBILITY_STATUS,
        message: `Eligibility status must be one of: ${ELIGIBILITY_STATUS.join(
          ", "
        )}`,
      },
      required: true,
      default: "Eligible",
    },

    // Current donor availability
    availabilityStatus: {
      type: String,
      enum: {
        values: AVAILABILITY_STATUS,
        message: `Availability status must be one of: ${AVAILABILITY_STATUS.join(
          ", "
        )}`,
      },
      required: true,
      default: "Available",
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

// Optimized for blood donor matching
donorSchema.index({
  bloodType: 1,
  rh: 1,
  eligibilityStatus: 1,
  availabilityStatus: 1,
});

// ======================================================
// Model
// ======================================================

const Donor = mongoose.model("Donor", donorSchema);

module.exports = Donor;