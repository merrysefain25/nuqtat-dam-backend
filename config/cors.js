// ======================================================
// Shared CORS configuration
// Used by both Express and Socket.IO so the API and the
// real-time notification server accept the same origins.
// ======================================================

const parseAllowedOrigins = () => {
  if (!process.env.FRONTEND_URL) {
    return [];
  }

  return process.env.FRONTEND_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const isOriginAllowed = (origin) => {
  // Requests without an Origin header (Postman, server-to-server)
  const allowedOrigins = parseAllowedOrigins();

  if (!origin) {
    return true;
  }

  // Development fallback: allow everything when no
  // allowlist is configured outside production.
  if (
    process.env.NODE_ENV !== "production" &&
    allowedOrigins.length === 0
  ) {
    return true;
  }

  return allowedOrigins.includes(origin);
};

module.exports = {
  parseAllowedOrigins,
  isOriginAllowed,
};
