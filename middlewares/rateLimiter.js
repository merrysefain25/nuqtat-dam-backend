const rateLimit = require("express-rate-limit");

// ======================================================
// Authentication Rate Limiter
// Limits login / register / password reset attempts
// from the same IP address.
// ======================================================

const WINDOW_MINUTES = Number(
  process.env.AUTH_RATE_LIMIT_WINDOW_MINUTES || 15
);

const MAX_ATTEMPTS = Number(
  process.env.AUTH_RATE_LIMIT_MAX || 10
);

const authLimiter = rateLimit({
  windowMs: WINDOW_MINUTES * 60 * 1000,

  limit: MAX_ATTEMPTS,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many authentication attempts. Please try again later.",
  },
});

module.exports = authLimiter;
