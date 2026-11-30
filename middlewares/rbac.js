// ==========================================
// Role Based Access Control
// ==========================================

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to perform this action",
      });
    }

    next();
  };
};

// ==========================================
// Owner OR Admin
// ==========================================

const ownerOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const isAdmin = req.user.role === "admin";

  const isOwner =
  String(req.user.id) === String(req.params.id);

  if (!isAdmin && !isOwner) {
    return res.status(403).json({
      success: false,
      message:
        "You can only access or modify your own data",
    });
  }

  next();
};

module.exports = {
  requireRole,
  ownerOrAdmin,
};