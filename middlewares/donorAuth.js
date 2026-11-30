const mongoose = require("mongoose");
const Donor = require("../models/donor");

const donorOwnerOrAdmin = async (req, res, next) => {
  try {
    // ==========================================
    // Authentication Check
    // ==========================================

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // ==========================================
    // Get Donor ID
    // ==========================================

    const donorId = req.params.id;

    if (!donorId) {
      return res.status(400).json({
        success: false,
        message: "Donor ID is required",
      });
    }

    // ==========================================
    // Validate MongoDB ObjectId
    // ==========================================

    if (!mongoose.Types.ObjectId.isValid(donorId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid donor ID",
      });
    }

    // ==========================================
    // Find Donor
    // ==========================================

    const donor = await Donor.findById(donorId);

    if (!donor) {
      return res.status(404).json({
        success: false,
        message: "Donor not found",
      });
    }

    // ==========================================
    // Check Permissions
    // ==========================================

    const isAdmin = req.user.role === "admin";

    const isOwner =
      String(donor.userId) === String(req.user.id);

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message:
          "You can only access or modify your own donor profile",
      });
    }

    // ==========================================
    // Attach Donor To Request
    // ==========================================

    req.donor = donor;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = donorOwnerOrAdmin;