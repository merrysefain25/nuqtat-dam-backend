const express = require("express");

const router = express.Router();

const auth = require("../middlewares/auth");
const { requireRole } = require("../middlewares/rbac");

const {
  createBloodUnit,
  getAllBloodUnits,
  getBloodUnitById,
  updateBloodUnit,
  deleteBloodUnit,
  releaseBloodUnit,
} = require("../controllers/bloodUnit");

// ======================================================
// Blood Unit Routes
// All routes are Admin Only
// ======================================================

// Protect all blood-unit routes
router.use(
  auth,
  requireRole("admin")
);

// ======================================================
// POST /blood-units
// Create Blood Unit
// ======================================================

router.post(
  "/",
  createBloodUnit
);

// ======================================================
// GET /blood-units
// Get All Blood Units
// ======================================================

router.get(
  "/",
  getAllBloodUnits
);

// ======================================================
// GET /blood-units/:id
// Get Blood Unit By ID
// ======================================================

router.get(
  "/:id",
  getBloodUnitById
);

// PUT /blood-units/:id
// Update Blood Unit

router.put(
  "/:id",
  updateBloodUnit
);

// DELETE /blood-units/:id
// Delete Blood Unit

router.delete(
  "/:id",
  deleteBloodUnit
);

// PATCH /blood-units/:id/release
// Release Blood Unit

router.patch(
  "/:id/release",
  releaseBloodUnit
);

module.exports = router;