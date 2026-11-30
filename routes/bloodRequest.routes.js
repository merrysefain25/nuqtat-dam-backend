const express = require("express");

const router = express.Router();

const auth = require("../middlewares/auth");
const { requireRole } = require("../middlewares/rbac");

const {
  createBloodRequest,
  getAllBloodRequests,
  getBloodRequestById,
  updateBloodRequest,
  deleteBloodRequest,
  getBloodRequestMatches,
} = require("../controllers/bloodRequest.controller");

// ======================================================
// Blood Requests
// ======================================================

// Create a blood request
// Only authenticated requesters can create requests.
router.post(
  "/",
  auth,
  requireRole("requester"),
  createBloodRequest
);

// Get all accessible blood requests
// Admin: all requests
// Requester: own requests
router.get(
  "/",
  auth,
  getAllBloodRequests
);

// Find compatible donors for a specific request
router.get(
  "/:id/matches",
  auth,
  getBloodRequestMatches
);

// Get a specific blood request
router.get(
  "/:id",
  auth,
  getBloodRequestById
);

// Update a blood request
// Ownership/admin authorization is handled by the controller.
router.put(
  "/:id",
  auth,
  updateBloodRequest
);

// Delete a blood request
// Ownership/admin authorization is handled by the controller.
router.delete(
  "/:id",
  auth,
  deleteBloodRequest
);

module.exports = router;