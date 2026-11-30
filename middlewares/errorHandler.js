const errorHandler = (err, req, res, next) => {
  console.error(err.stack || err);

  // ======================================================
  // Mongoose Cast Error
  // ======================================================

  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path}`,
    });
  }

  // ======================================================
  // Mongoose Validation Error
  // ======================================================

  if (err.name === "ValidationError") {
    const errors = Object.values(err.errors).map(
      (error) => error.message
    );

    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
  }

  // ======================================================
  // Duplicate Key
  // ======================================================

  if (err.code === 11000) {
    const field =
      Object.keys(err.keyValue || {})[0] || "field";

    return res.status(409).json({
      success: false,
      message: `${field} already exists`,
    });
  }

  // ======================================================
  // CORS Error
  // ======================================================

  if (
    err.message &&
    err.message.startsWith("CORS:")
  ) {
    return res.status(403).json({
      success: false,
      message: "Origin is not allowed",
    });
  }

  // ======================================================
  // Default Error
  // ======================================================

  const statusCode = err.statusCode || 500;

  const isProduction =
    process.env.NODE_ENV === "production";

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode === 500 && isProduction
        ? "Internal Server Error"
        : err.message || "Internal Server Error",
  });
};

module.exports = errorHandler;