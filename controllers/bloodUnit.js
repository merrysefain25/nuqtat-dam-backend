const mongoose = require("mongoose");

const BloodUnit = require("../models/bloodUnit");

// ======================================================
// Constants
// ======================================================

const BLOOD_TYPES = ["A", "B", "AB", "O"];

const RH_TYPES = ["Positive", "Negative"];

const STATUSES = [
  "Available",
  "Reserved",
  "Released",
  "Expired",
];

// ======================================================
// Helper Functions
// ======================================================

const isAdmin = (req) => {
  return req.user && req.user.role === "admin";
};

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

const normalizeValue = (value) => {
  return typeof value === "string" ? value.trim() : value;
};

// ======================================================
// Mark Expired Blood Units
// ======================================================

// A blood unit stays usable through its whole expiration day:
// it only becomes Expired after that day has fully passed.
const endOfDay = (date) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

const updateExpiredStatus = async (bloodUnit) => {
  if (
    bloodUnit.status !== "Released" &&
    bloodUnit.status !== "Expired" &&
    endOfDay(bloodUnit.expirationDate) < new Date()
  ) {
    bloodUnit.status = "Expired";
    bloodUnit.releasedBy = null;

    await bloodUnit.save();
  }

  return bloodUnit;
};

// ======================================================
// Validate Dates
// ======================================================

const validateDates = (collectionDate, expirationDate) => {
  const collection = new Date(collectionDate);
  const expiration = new Date(expirationDate);

  if (Number.isNaN(collection.getTime())) {
    return "Invalid collectionDate";
  }

  if (Number.isNaN(expiration.getTime())) {
    return "Invalid expirationDate";
  }

  if (expiration <= collection) {
    return "expirationDate must be after collectionDate";
  }

  return null;
};

// ======================================================
// POST /blood-units
// Create Blood Unit
// ======================================================

exports.createBloodUnit = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only admin can create blood units",
      });
    }

    // --------------------------------------------------
    // Get Data
    // --------------------------------------------------

    let {
      bloodType,
      rh,
      collectionDate,
      expirationDate,
      status = "Available",
    } = req.body;

    bloodType = normalizeValue(bloodType)?.toUpperCase();
    rh = normalizeValue(rh);
    status = normalizeValue(status);

    // --------------------------------------------------
    // Required Fields
    // --------------------------------------------------

    if (
      !bloodType ||
      !rh ||
      !collectionDate ||
      !expirationDate
    ) {
      return res.status(400).json({
        success: false,
        message:
          "bloodType, rh, collectionDate and expirationDate are required",
      });
    }

    // --------------------------------------------------
    // Blood Type Validation
    // --------------------------------------------------

    if (!BLOOD_TYPES.includes(bloodType)) {
      return res.status(400).json({
        success: false,
        message: "bloodType must be A, B, AB or O",
      });
    }

    // --------------------------------------------------
    // Rh Validation
    // --------------------------------------------------

    if (!RH_TYPES.includes(rh)) {
      return res.status(400).json({
        success: false,
        message: "rh must be Positive or Negative",
      });
    }

    // --------------------------------------------------
    // Status Validation
    // --------------------------------------------------

    if (!STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit status",
      });
    }

    // --------------------------------------------------
    // Released Status Protection
    // A new unit must not be created as Released.
    // It must use the release endpoint.
    // --------------------------------------------------

    if (status === "Released") {
      return res.status(400).json({
        success: false,
        message:
          "A new blood unit cannot be created with Released status",
      });
    }

    // --------------------------------------------------
    // Date Validation
    // --------------------------------------------------

    const dateError = validateDates(
      collectionDate,
      expirationDate
    );

    if (dateError) {
      return res.status(400).json({
        success: false,
        message: dateError,
      });
    }

    // --------------------------------------------------
    // Create Blood Unit
    // --------------------------------------------------

    const bloodUnit = await BloodUnit.create({
      bloodType,
      rh,
      collectionDate,
      expirationDate,
      status,
      releasedBy: null,
    });

    return res.status(201).json({
      success: true,
      message: "Blood unit created successfully",
      bloodUnit,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /blood-units
// Get All Blood Units
// ======================================================

exports.getAllBloodUnits = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only admin can manage blood units",
      });
    }

    // --------------------------------------------------
    // Get All Blood Units
    // --------------------------------------------------

    let bloodUnits = await BloodUnit.find()
      .populate("releasedBy", "name email role")
      .sort({ createdAt: -1 });

    // --------------------------------------------------
    // Automatically Mark Expired Units
    // --------------------------------------------------

    for (const bloodUnit of bloodUnits) {
      await updateExpiredStatus(bloodUnit);
    }

    // --------------------------------------------------
    // Get Updated Data
    // --------------------------------------------------

    bloodUnits = await BloodUnit.find()
      .populate("releasedBy", "name email role")
      .sort({ createdAt: -1 });

    // --------------------------------------------------
    // Response
    // --------------------------------------------------

    return res.status(200).json({
      success: true,
      count: bloodUnits.length,
      bloodUnits,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /blood-units/:id
// Get Blood Unit By ID
// ======================================================

exports.getBloodUnitById = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only admin can manage blood units",
      });
    }

    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID",
      });
    }

    // --------------------------------------------------
    // Find Blood Unit
    // --------------------------------------------------

    const bloodUnit = await BloodUnit.findById(id).populate(
      "releasedBy",
      "name email role"
    );

    if (!bloodUnit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found",
      });
    }

    // --------------------------------------------------
    // Automatically Mark Expired Unit
    // --------------------------------------------------

    await updateExpiredStatus(bloodUnit);

    // --------------------------------------------------
    // Response
    // --------------------------------------------------

    return res.status(200).json({
      success: true,
      bloodUnit,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// PUT /blood-units/:id
// Update Blood Unit
// ======================================================

exports.updateBloodUnit = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only admin can manage blood units",
      });
    }

    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID",
      });
    }

    // --------------------------------------------------
    // Find Blood Unit
    // --------------------------------------------------

    const bloodUnit = await BloodUnit.findById(id);

    if (!bloodUnit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found",
      });
    }

    // --------------------------------------------------
    // Automatically Mark Expired Unit
    // --------------------------------------------------

    await updateExpiredStatus(bloodUnit);

    // --------------------------------------------------
// Released / Expired Units Cannot Be Modified
// --------------------------------------------------

if (bloodUnit.status === "Released") {
  return res.status(400).json({
    success: false,
    message:
      "Released blood units cannot be modified",
  });
}

if (bloodUnit.status === "Expired") {
  return res.status(400).json({
    success: false,
    message:
      "Expired blood units cannot be modified",
  });
}

    // --------------------------------------------------
    // Get Data
    // --------------------------------------------------

    let {
      bloodType,
      rh,
      collectionDate,
      expirationDate,
      status,
    } = req.body;

    // --------------------------------------------------
    // Normalize Values
    // --------------------------------------------------

    if (bloodType !== undefined) {
      bloodType = normalizeValue(bloodType)?.toUpperCase();
    }

    if (rh !== undefined) {
      rh = normalizeValue(rh);
    }

    if (status !== undefined) {
      status = normalizeValue(status);
    }

    // --------------------------------------------------
    // Validate Blood Type
    // --------------------------------------------------

    if (
      bloodType !== undefined &&
      !BLOOD_TYPES.includes(bloodType)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "bloodType must be A, B, AB or O",
      });
    }

    // --------------------------------------------------
    // Validate Rh
    // --------------------------------------------------

    if (
      rh !== undefined &&
      !RH_TYPES.includes(rh)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "rh must be Positive or Negative",
      });
    }

    // --------------------------------------------------
    // Validate Status
    // --------------------------------------------------

    if (
      status !== undefined &&
      !STATUSES.includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit status",
      });
    }

    // --------------------------------------------------
    // Released Status Protection
    // Release must happen through the release endpoint.
    // --------------------------------------------------

    if (status === "Released") {
      return res.status(400).json({
        success: false,
        message:
          "Use PATCH /blood-units/:id/release to release a blood unit",
      });
    }

    // --------------------------------------------------
    // Validate Dates
    // --------------------------------------------------

    const newCollectionDate =
      collectionDate !== undefined
        ? collectionDate
        : bloodUnit.collectionDate;

    const newExpirationDate =
      expirationDate !== undefined
        ? expirationDate
        : bloodUnit.expirationDate;

    const dateError = validateDates(
      newCollectionDate,
      newExpirationDate
    );

    if (dateError) {
      return res.status(400).json({
        success: false,
        message: dateError,
      });
    }

    // --------------------------------------------------
    // Apply Changes
    // --------------------------------------------------

    if (bloodType !== undefined) {
      bloodUnit.bloodType = bloodType;
    }

    if (rh !== undefined) {
      bloodUnit.rh = rh;
    }

    if (collectionDate !== undefined) {
      bloodUnit.collectionDate = collectionDate;
    }

    if (expirationDate !== undefined) {
      bloodUnit.expirationDate = expirationDate;
    }

    if (status !== undefined) {
      bloodUnit.status = status;

      // releasedBy only belongs to Released units
      if (status !== "Released") {
        bloodUnit.releasedBy = null;
      }
    }

    // --------------------------------------------------
    // Save
    // --------------------------------------------------

    await bloodUnit.save();

    // --------------------------------------------------
    // Return Updated Unit
    // --------------------------------------------------

    const updatedBloodUnit =
      await BloodUnit.findById(bloodUnit._id).populate(
        "releasedBy",
        "name email role"
      );

    return res.status(200).json({
      success: true,
      message: "Blood unit updated successfully",
      bloodUnit: updatedBloodUnit,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// DELETE /blood-units/:id
// Delete Blood Unit
// ======================================================

exports.deleteBloodUnit = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only admin can manage blood units",
      });
    }

    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID",
      });
    }

    // --------------------------------------------------
    // Find Blood Unit
    // --------------------------------------------------

    const bloodUnit = await BloodUnit.findById(id);

    if (!bloodUnit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found",
      });
    }

    // --------------------------------------------------
    // Automatically Mark Expired Unit
    // --------------------------------------------------

    await updateExpiredStatus(bloodUnit);

    // --------------------------------------------------
    // Released Units Cannot Be Deleted
    // --------------------------------------------------

    if (bloodUnit.status === "Released") {
      return res.status(400).json({
        success: false,
        message:
          "Released blood units cannot be deleted",
      });
    }

    // --------------------------------------------------
    // Delete
    // --------------------------------------------------

    await bloodUnit.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Blood unit deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// PATCH /blood-units/:id/release
// Release Blood Unit
// ======================================================

exports.releaseBloodUnit = async (req, res, next) => {
  try {
    // --------------------------------------------------
    // Admin Authorization
    // --------------------------------------------------

    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin can release blood units",
      });
    }

    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID",
      });
    }

    // --------------------------------------------------
    // Find Blood Unit
    // --------------------------------------------------

    const bloodUnit = await BloodUnit.findById(id);

    if (!bloodUnit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found",
      });
    }

    // --------------------------------------------------
    // Already Released
    // --------------------------------------------------

    if (bloodUnit.status === "Released") {
      return res.status(400).json({
        success: false,
        message:
          "Blood unit is already released",
      });
    }

    // --------------------------------------------------
    // Already Expired
    // --------------------------------------------------

    if (bloodUnit.status === "Expired") {
      return res.status(400).json({
        success: false,
        message:
          "Expired blood unit cannot be released",
      });
    }

    // --------------------------------------------------
    // Check Expiration Date
    // --------------------------------------------------

    if (
      endOfDay(bloodUnit.expirationDate) < new Date()
    ) {
      bloodUnit.status = "Expired";
      bloodUnit.releasedBy = null;

      await bloodUnit.save();

      return res.status(400).json({
        success: false,
        message:
          "Blood unit is expired and cannot be released",
      });
    }

    // --------------------------------------------------
    // Release Blood Unit
    // --------------------------------------------------

    bloodUnit.status = "Released";
    bloodUnit.releasedBy = req.user.id;

    await bloodUnit.save();

    // --------------------------------------------------
    // Return Released Unit
    // --------------------------------------------------

    const releasedBloodUnit =
      await BloodUnit.findById(bloodUnit._id).populate(
        "releasedBy",
        "name email role"
      );

    return res.status(200).json({
      success: true,
      message: "Blood unit released successfully",
      bloodUnit: releasedBloodUnit,
    });
  } catch (error) {
    next(error);
  }
};