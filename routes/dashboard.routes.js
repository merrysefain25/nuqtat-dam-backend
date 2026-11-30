const express = require("express");

const router = express.Router();

const auth = require("../middlewares/auth");
const { requireRole } = require("../middlewares/rbac");

const {
  getDashboardSummary,
} = require("../controllers/dashboard.controller");

// ======================================================
// GET /dashboard/summary
// Admin dashboard statistics
// ======================================================

router.get(
  "/summary",
  auth,
  requireRole("admin"),
  getDashboardSummary
);

module.exports = router;
