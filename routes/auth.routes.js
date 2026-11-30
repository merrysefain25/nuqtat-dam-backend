const express = require("express");

const router = express.Router();

const authLimiter = require("../middlewares/rateLimiter");

const {
  register,
  login,
  forgotPassword,
  resetPassword,
} = require("../controllers/auth.controller");

// ======================================================
// Authentication Routes
// ======================================================

// Register
router.post(
  "/register",
  authLimiter,
  register
);

// Login
router.post(
  "/login",
  authLimiter,
  login
);

// Forgot password - generate a recovery code
router.post(
  "/forgot-password",
  authLimiter,
  forgotPassword
);

// Reset password - set a new password with the recovery code
router.post(
  "/reset-password",
  authLimiter,
  resetPassword
);

module.exports = router;