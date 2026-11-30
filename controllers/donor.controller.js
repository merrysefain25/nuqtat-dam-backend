const mongoose = require("mongoose");
const Donor = require("../models/donor");
const { nextEligibleDate } = require("../utils/eligibility");

// ======================================================
// Constants
// ======================================================

const BLOOD_TYPES = ["A", "B", "AB", "O"];
const RH_TYPES = ["Positive", "Negative"];
const AVAILABILITY_STATUSES = ["Available", "Unavailable"];

const DONATION_INTERVAL_DAYS = 56;

// ======================================================
// Helper: Validate MongoDB ObjectId
// ======================================================

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

// ======================================================
// Helper: Calculate Donor Eligibility
// ======================================================

const calculateEligibility = (lastDonationDate) => {
  // No previous donation
  if (!lastDonationDate) {
    return {
      status: "Eligible",
      daysSinceLastDonation: null,
      message: "No previous donation recorded. Eligible to donate.",
    };
  }

  const lastDonation = new Date(lastDonationDate);

  // Invalid date
  if (Number.isNaN(lastDonation.getTime())) {
    return {
      status: "Deferred",
      daysSinceLastDonation: null,
      message: "Invalid last donation date.",
    };
  }

  const today = new Date();

  const differenceInMs =
    today.getTime() - lastDonation.getTime();

  const daysSinceLastDonation = Math.floor(
    differenceInMs / (1000 * 60 * 60 * 24)
  );

  // Future date
  if (daysSinceLastDonation < 0) {
    return {
      status: "Deferred",
      daysSinceLastDonation: 0,
      message: "Last donation date cannot be in the future.",
    };
  }

  // Eligible after 56 days
  if (daysSinceLastDonation >= DONATION_INTERVAL_DAYS) {
    return {
      status: "Eligible",
      daysSinceLastDonation,
      message: `Eligible to donate (${daysSinceLastDonation} days since last donation).`,
    };
  }

  const remainingDays =
    DONATION_INTERVAL_DAYS - daysSinceLastDonation;

  return {
    status: "Deferred",
    daysSinceLastDonation,
    message: `Deferred: Must wait ${remainingDays} more days before donating.`,
  };
};

// ======================================================
// Helper: Validate Blood Type & Rh
// ======================================================

const validateDonorFields = (bloodType, rh) => {
  if (
    bloodType !== undefined &&
    !BLOOD_TYPES.includes(bloodType)
  ) {
    return "Invalid blood type.";
  }

  if (
    rh !== undefined &&
    !RH_TYPES.includes(rh)
  ) {
    return "Invalid Rh value.";
  }

  return null;
};

// ======================================================
// Helper: Validate Availability Status
// ======================================================

const validateAvailabilityStatus = (availabilityStatus) => {
  if (
    availabilityStatus !== undefined &&
    !AVAILABILITY_STATUSES.includes(availabilityStatus)
  ) {
    return "availabilityStatus must be Available or Unavailable.";
  }

  return null;
};

// ======================================================
// Helper: Validate Last Donation Date
// ======================================================

const validateLastDonationDate = (lastDonationDate) => {
  // null means remove previous donation date
  if (lastDonationDate === null) {
    return {
      valid: true,
      value: null,
    };
  }

  const date = new Date(lastDonationDate);

  if (Number.isNaN(date.getTime())) {
    return {
      valid: false,
      message: "Invalid lastDonationDate.",
    };
  }

  if (date > new Date()) {
    return {
      valid: false,
      message: "lastDonationDate cannot be in the future.",
    };
  }

  return {
    valid: true,
    value: date,
  };
};

// ======================================================
// POST /donors
// Create Donor Profile
// ======================================================

exports.createDonor = async (req, res, next) => {
  try {
    // Only donor users can create donor profiles
    if (!req.user || req.user.role !== "donor") {
      return res.status(403).json({
        success: false,
        message:
          "Only users with donor role can create a donor profile.",
      });
    }

    const {
      bloodType,
      rh,
      lastDonationDate,
    } = req.body;

    // Required fields
    if (!bloodType || !rh) {
      return res.status(400).json({
        success: false,
        message: "bloodType and rh are required.",
      });
    }

    // Validate blood type and Rh
    const validationError = validateDonorFields(
      bloodType,
      rh
    );

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    // Validate last donation date
    let validatedLastDonationDate = null;

    if (
      lastDonationDate !== undefined &&
      lastDonationDate !== null
    ) {
      const dateValidation =
        validateLastDonationDate(lastDonationDate);

      if (!dateValidation.valid) {
        return res.status(400).json({
          success: false,
          message: dateValidation.message,
        });
      }

      validatedLastDonationDate = dateValidation.value;
    }

    // Prevent duplicate donor profile
    const existingDonor = await Donor.findOne({
      userId: req.user.id,
    });

    if (existingDonor) {
      return res.status(409).json({
        success: false,
        message: "Donor profile already exists.",
      });
    }

    // Calculate eligibility automatically
    const eligibility = calculateEligibility(
      validatedLastDonationDate
    );

    // Create donor
    const donor = await Donor.create({
      userId: req.user.id,
      bloodType,
      rh,
      lastDonationDate: validatedLastDonationDate,
      eligibilityStatus: eligibility.status,
      availabilityStatus: "Available",
    });

    return res.status(201).json({
      success: true,
      message: "Donor profile created successfully.",
      donor,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /donors/me
// Get My Donor Profile
// ======================================================

exports.getMyProfile = async (req, res, next) => {
  try {
    const donor = await Donor.findOne({
      userId: req.user.id,
    }).populate("userId", "name email role");

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    // Always report current eligibility (computed from the date)
    // so the page never shows stale values or a blank day count.
    const current = calculateEligibility(donor.lastDonationDate);

    if (donor.eligibilityStatus !== current.status) {
      donor.eligibilityStatus = current.status;
      await donor.save();
    }

    const donorJson = donor.toObject();
    donorJson.daysSinceLastDonation = current.daysSinceLastDonation;
    donorJson.nextEligibleDate = nextEligibleDate(donor.lastDonationDate);

    return res.status(200).json({
      success: true,
      donor: donorJson,
      daysSinceLastDonation: current.daysSinceLastDonation,
      eligibilityMessage: current.message,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// PUT /donors/me
// Update My Donor Profile
// ======================================================

exports.updateMyProfile = async (req, res, next) => {
  try {
    const donor = await Donor.findOne({
      userId: req.user.id,
    });

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    const {
      bloodType,
      rh,
      lastDonationDate,
      availabilityStatus,
      eligibilityStatus,
    } = req.body;

    // Eligibility cannot be changed manually
    if (eligibilityStatus !== undefined) {
      return res.status(403).json({
        success: false,
        message:
          "eligibilityStatus is calculated automatically and cannot be changed manually.",
      });
    }

    // Validate blood type and Rh
    const validationError = validateDonorFields(
      bloodType,
      rh
    );

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    // Validate availability
    const availabilityError =
      validateAvailabilityStatus(availabilityStatus);

    if (availabilityError) {
      return res.status(400).json({
        success: false,
        message: availabilityError,
      });
    }

    // Update blood type
    if (bloodType !== undefined) {
      donor.bloodType = bloodType;
    }

    // Update Rh
    if (rh !== undefined) {
      donor.rh = rh;
    }

    // Update last donation date
    if (lastDonationDate !== undefined) {
      const dateValidation =
        validateLastDonationDate(lastDonationDate);

      if (!dateValidation.valid) {
        return res.status(400).json({
          success: false,
          message: dateValidation.message,
        });
      }

      donor.lastDonationDate = dateValidation.value;

      // Recalculate eligibility
      const eligibility = calculateEligibility(
        donor.lastDonationDate
      );

      donor.eligibilityStatus = eligibility.status;
    }

    // Update availability
    if (availabilityStatus !== undefined) {
      donor.availabilityStatus = availabilityStatus;
    }

    await donor.save();

    return res.status(200).json({
      success: true,
      message: "Donor profile updated successfully.",
      donor,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// DELETE /donors/me
// Delete My Donor Profile
// ======================================================

exports.deleteMyProfile = async (req, res, next) => {
  try {
    const donor = await Donor.findOneAndDelete({
      userId: req.user.id,
    });

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Donor profile deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// POST /donors/me/medical-check
// Check My Medical Eligibility
// ======================================================

exports.checkMyMedicalEligibility = async (
  req,
  res,
  next
) => {
  try {
    const donor = await Donor.findOne({
      userId: req.user.id,
    });

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor profile not found.",
      });
    }

    const eligibility = calculateEligibility(
      donor.lastDonationDate
    );

    donor.eligibilityStatus = eligibility.status;

    await donor.save();

    return res.status(200).json({
      success: true,
      eligibilityStatus: eligibility.status,
      daysSinceLastDonation:
        eligibility.daysSinceLastDonation,
      lastDonationDate: donor.lastDonationDate,
      message: eligibility.message,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /donors
// Admin - Get All Donors
// ======================================================

exports.getAllDonors = async (req, res, next) => {
  try {
    const donors = await Donor.find()
      .populate("userId", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: donors.length,
      donors,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /donors/:id
// Admin - Get Donor By ID
// ======================================================

exports.getDonorById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ObjectId
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid donor ID.",
      });
    }

    const donor = await Donor.findById(id).populate(
      "userId",
      "name email role"
    );

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor not found.",
      });
    }

    return res.status(200).json({
      success: true,
      donor,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// PUT /donors/:id
// Admin - Update Donor
// ======================================================

exports.updateDonor = async (req, res, next) => {
  try {
    // req.donor should be set by authorization middleware
    const donor = req.donor;

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor not found.",
      });
    }

    const {
      bloodType,
      rh,
      lastDonationDate,
      availabilityStatus,
      eligibilityStatus,
    } = req.body;

    // Eligibility cannot be changed manually
    if (eligibilityStatus !== undefined) {
      return res.status(403).json({
        success: false,
        message:
          "eligibilityStatus is calculated automatically and cannot be changed manually.",
      });
    }

    // Validate blood type and Rh
    const validationError = validateDonorFields(
      bloodType,
      rh
    );

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    // Validate availability
    const availabilityError =
      validateAvailabilityStatus(availabilityStatus);

    if (availabilityError) {
      return res.status(400).json({
        success: false,
        message: availabilityError,
      });
    }

    // Update blood type
    if (bloodType !== undefined) {
      donor.bloodType = bloodType;
    }

    // Update Rh
    if (rh !== undefined) {
      donor.rh = rh;
    }

    // Update last donation date
    if (lastDonationDate !== undefined) {
      const dateValidation =
        validateLastDonationDate(lastDonationDate);

      if (!dateValidation.valid) {
        return res.status(400).json({
          success: false,
          message: dateValidation.message,
        });
      }

      donor.lastDonationDate = dateValidation.value;

      // Recalculate eligibility automatically
      const eligibility = calculateEligibility(
        donor.lastDonationDate
      );

      donor.eligibilityStatus = eligibility.status;
    }

    // Update availability
    if (availabilityStatus !== undefined) {
      donor.availabilityStatus = availabilityStatus;
    }

    await donor.save();

    return res.status(200).json({
      success: true,
      message: "Donor updated successfully.",
      donor,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// DELETE /donors/:id
// Admin - Delete Donor
// ======================================================

exports.deleteDonor = async (req, res, next) => {
  try {
    const donor = req.donor;

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor not found.",
      });
    }

    await donor.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Donor deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// POST /donors/:id/medical-check
// Admin - Medical Check
// ======================================================

exports.medicalCheck = async (req, res, next) => {
  try {
    const donor = req.donor;

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor not found.",
      });
    }

    const eligibility = calculateEligibility(
      donor.lastDonationDate
    );

    donor.eligibilityStatus = eligibility.status;

    await donor.save();

    return res.status(200).json({
      success: true,
      donor,
      eligibilityStatus: eligibility.status,
      daysSinceLastDonation:
        eligibility.daysSinceLastDonation,
      lastDonationDate: donor.lastDonationDate,
      message: eligibility.message,
    });
  } catch (error) {
    next(error);
  }
};