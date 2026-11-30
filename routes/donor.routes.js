const express = require("express");

const router = express.Router();

const auth = require("../middlewares/auth");
const {
  requireRole,
} = require("../middlewares/rbac");

const donorOwnerOrAdmin = require("../middlewares/donorAuth");

const {
  createDonor,
  getMyProfile,
  updateMyProfile,
  deleteMyProfile,
  checkMyMedicalEligibility,
  getAllDonors,
  getDonorById,
  updateDonor,
  deleteDonor,
  medicalCheck,
} = require("../controllers/donor.controller");

// ======================================================
// Donor Own Profile
// ======================================================

// POST /donors
// Create donor profile
// Donor only
router.post(
  "/",
  auth,
  requireRole("donor"),
  createDonor
);

// GET /donors/me
// Get current donor profile
// Donor only
router.get(
  "/me",
  auth,
  requireRole("donor"),
  getMyProfile
);

// PUT /donors/me
// Update current donor profile
// Donor only
router.put(
  "/me",
  auth,
  requireRole("donor"),
  updateMyProfile
);

// DELETE /donors/me
// Delete current donor profile
// Donor only
router.delete(
  "/me",
  auth,
  requireRole("donor"),
  deleteMyProfile
);

// POST /donors/me/medical-check
// Check current donor's medical eligibility
// Donor only
router.post(
  "/me/medical-check",
  auth,
  requireRole("donor"),
  checkMyMedicalEligibility
);

// ======================================================
// Admin
// ======================================================

// GET /donors
// Get all donors
// Admin only
router.get(
  "/",
  auth,
  requireRole("admin"),
  getAllDonors
);

// ======================================================
// Donor / Admin Specific Profile
// ======================================================

// GET /donors/:id
// Donor owner or Admin
router.get(
  "/:id",
  auth,
  donorOwnerOrAdmin,
  getDonorById
);

// PUT /donors/:id
// Donor owner or Admin
router.put(
  "/:id",
  auth,
  donorOwnerOrAdmin,
  updateDonor
);

// DELETE /donors/:id
// Donor owner or Admin
router.delete(
  "/:id",
  auth,
  donorOwnerOrAdmin,
  deleteDonor
);

// POST /donors/:id/medical-check
// Donor owner or Admin
router.post(
  "/:id/medical-check",
  auth,
  donorOwnerOrAdmin,
  medicalCheck
);

module.exports = router;