const mongoose = require("mongoose");

const User = require("../models/users");
const Donor = require("../models/donor");
const BloodRequest = require("../models/bloodRequests");

// ==========================================
// Constants
// ==========================================

const ALLOWED_ROLES = [
  "donor",
  "requester",
  "admin",
];

// ==========================================
// Public User Data
// Never return password
// ==========================================

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

// ==========================================
// Validate ObjectId
// ==========================================

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

// ==========================================
// GET /users
// Admin only
// ==========================================

exports.getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find()
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: users.length,
      users,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET /users/me
// Authenticated user
// ==========================================

exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select(
      "-password"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// PUT /users/me
// Authenticated user
// ==========================================

exports.updateMe = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role,
    } = req.body;

    // ==========================================
    // Prevent Role Modification
    // ==========================================

    if (role !== undefined) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your role",
      });
    }

    // ==========================================
    // Find User
    // ==========================================

    const user = await User.findById(
      req.user.id
    ).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==========================================
    // Update Name
    // ==========================================

    if (name !== undefined) {
      if (typeof name !== "string") {
        return res.status(400).json({
          success: false,
          message: "Name must be a string",
        });
      }

      const trimmedName = name.trim();

      if (trimmedName.length < 2) {
        return res.status(400).json({
          success: false,
          message:
            "Name must be at least 2 characters",
        });
      }

      user.name = trimmedName;
    }

    // ==========================================
    // Update Email
    // ==========================================

    if (email !== undefined) {
      if (typeof email !== "string") {
        return res.status(400).json({
          success: false,
          message: "Email must be a string",
        });
      }

      const normalizedEmail =
        email.trim().toLowerCase();

      if (!normalizedEmail) {
        return res.status(400).json({
          success: false,
          message: "Email cannot be empty",
        });
      }

      // Check duplicate email
      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "Email is already registered",
        });
      }

      user.email = normalizedEmail;
    }

    // ==========================================
    // Update Password
    // ==========================================

    if (password !== undefined) {
      if (typeof password !== "string") {
        return res.status(400).json({
          success: false,
          message: "Password must be a string",
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message:
            "Password must be at least 6 characters",
        });
      }

      /*
       * Password will be automatically hashed
       * by User model pre("save") middleware.
       */
      user.password = password;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET /users/:id
// Admin OR owner
// ==========================================

exports.getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // ==========================================
    // Validate User ID
    // ==========================================

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ==========================================
    // Find User
    // ==========================================

    const user = await User.findById(id).select(
      "-password"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// PUT /users/:id
// Admin OR owner
// ==========================================

exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    const {
      name,
      email,
      password,
      role,
    } = req.body;

    // ==========================================
    // Validate User ID
    // ==========================================

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ==========================================
    // Find User
    // ==========================================

    const user = await User.findById(id).select(
      "+password"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==========================================
    // Role Validation
    // ==========================================

    if (role !== undefined) {
      // Only admin can change roles
      if (req.user.role !== "admin") {
        return res.status(403).json({
          success: false,
          message:
            "Only admin can change user role",
        });
      }

      // Validate role value
      if (!ALLOWED_ROLES.includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid role",
        });
      }

      // ==========================================
      // Prevent Removing Own Admin Role
      // ==========================================

      if (
        req.user.id.toString() ===
          user._id.toString() &&
        role !== "admin"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Admin cannot remove their own admin role",
        });
      }

      // ==========================================
      // Prevent Removing Last Admin
      // ==========================================

      if (
        user.role === "admin" &&
        role !== "admin"
      ) {
        const adminCount =
          await User.countDocuments({
            role: "admin",
          });

        if (adminCount <= 1) {
          return res.status(400).json({
            success: false,
            message:
              "The last admin cannot be removed",
          });
        }
      }

      user.role = role;
    }

    // ==========================================
    // Update Name
    // ==========================================

    if (name !== undefined) {
      if (typeof name !== "string") {
        return res.status(400).json({
          success: false,
          message: "Name must be a string",
        });
      }

      const trimmedName = name.trim();

      if (trimmedName.length < 2) {
        return res.status(400).json({
          success: false,
          message:
            "Name must be at least 2 characters",
        });
      }

      user.name = trimmedName;
    }

    // ==========================================
    // Update Email
    // ==========================================

    if (email !== undefined) {
      if (typeof email !== "string") {
        return res.status(400).json({
          success: false,
          message: "Email must be a string",
        });
      }

      const normalizedEmail =
        email.trim().toLowerCase();

      if (!normalizedEmail) {
        return res.status(400).json({
          success: false,
          message: "Email cannot be empty",
        });
      }

      // Check duplicate email
      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message:
            "Email is already registered",
        });
      }

      user.email = normalizedEmail;
    }

    // ==========================================
    // Update Password
    // ==========================================

    if (password !== undefined) {
      if (typeof password !== "string") {
        return res.status(400).json({
          success: false,
          message: "Password must be a string",
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message:
            "Password must be at least 6 characters",
        });
      }

      /*
       * Password will be automatically hashed
       * by User model pre("save") middleware.
       */
      user.password = password;
    }

    // ==========================================
    // Save User
    // ==========================================

    await user.save();

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE /users/:id
// Admin only
// ==========================================

exports.deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    // ==========================================
    // Validate User ID
    // ==========================================

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ==========================================
    // Prevent Admin From Deleting Himself
    // ==========================================

    if (
      req.user.id.toString() === id.toString()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Admin cannot delete their own account",
      });
    }

    // ==========================================
    // Find User
    // ==========================================

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==========================================
    // Prevent Deleting Last Admin
    // ==========================================

    if (user.role === "admin") {
      const adminCount =
        await User.countDocuments({
          role: "admin",
        });

      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message:
            "The last admin cannot be deleted",
        });
      }
    }

    // ==========================================
    // Delete User
    // ==========================================

    await User.findByIdAndDelete(id);

    // ==========================================
    // Delete Related Donor Profile
    // ==========================================

    await Donor.deleteMany({
      userId: id,
    });

    // ==========================================
    // Delete Related Blood Requests
    // ==========================================

    await BloodRequest.deleteMany({
      userId: id,
    });

    // ==========================================
    // Response
    // ==========================================

    return res.status(200).json({
      success: true,
      message:
        "User and related data deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
// ======================================================
// POST /users
// Create a user (Admin only)
// ======================================================

exports.createUser = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role,
    } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (typeof name !== "string") {
      return res.status(400).json({
        success: false,
        message: "Name must be a string",
      });
    }

    if (typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email must be a string",
      });
    }

    if (typeof password !== "string" || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const userRole = role || "requester";

    if (trimmedName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Name must be at least 2 characters",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (!ALLOWED_ROLES.includes(userRole)) {
      return res.status(400).json({
        success: false,
        message: `Role must be one of: ${ALLOWED_ROLES.join(", ")}`,
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password,
      role: userRole,
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    next(error);
  }
};
