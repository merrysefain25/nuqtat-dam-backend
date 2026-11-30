const jwt = require("jsonwebtoken");

const auth = (req, res, next) => {
  try {
    // ======================================================
    // Check JWT Secret
    // ======================================================

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Authentication configuration error",
      });
    }

    // ======================================================
    // Authorization Header
    // ======================================================

    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: "Authorization header is required",
      });
    }

    // ======================================================
    // Bearer Token
    // ======================================================

    const parts = authHeader.trim().split(/\s+/);

    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== "bearer"
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Authorization format must be: Bearer <token>",
      });
    }

    const token = parts[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Token is required",
      });
    }

    // ======================================================
    // Verify JWT
    // ======================================================

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // ======================================================
    // Validate Payload
    // ======================================================

    if (!decoded.id || !decoded.role) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload",
      });
    }

    const allowedRoles = [
      "donor",
      "requester",
      "admin",
    ];

    if (!allowedRoles.includes(decoded.role)) {
      return res.status(401).json({
        success: false,
        message: "Invalid user role in token",
      });
    }

    // ======================================================
    // Attach Authenticated User
    // ======================================================

    req.user = {
      id: String(decoded.id),
      role: decoded.role,
    };

    next();
  } catch (error) {
    // ======================================================
    // Token Expired
    // ======================================================

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message:
          "Token has expired. Please login again",
      });
    }

    // ======================================================
    // Invalid Token
    // ======================================================

    if (
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    next(error);
  }
};

module.exports = auth;