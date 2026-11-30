const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/users");

// ==========================================
// Generate JWT Token
// ==========================================

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

// ==========================================
// Public User Data
// ==========================================

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

// ==========================================
// POST /auth/register
// Register New User
// ==========================================

exports.register = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role,
    } = req.body;

    // ==========================================
    // Required Fields
    // ==========================================

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    // ==========================================
    // Normalize Input
    // ==========================================

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    // ==========================================
    // Validate Name
    // ==========================================

    if (normalizedName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Name must be at least 2 characters",
      });
    }

    // ==========================================
    // Validate Email
    // ==========================================

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    // ==========================================
    // Validate Password
    // ==========================================

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    // ==========================================
    // Validate Role
    // ==========================================

    const allowedRoles = [
      "donor",
      "requester",
      
    ];

    const userRole = role || "requester";

    if (!allowedRoles.includes(userRole)) {
      return res.status(400).json({
        success: false,
        message:
          "Role must be donor, requester ",
      });
    }

    // ==========================================
    // Check Existing User
    // ==========================================

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    // ==========================================
    // Create User
    // ==========================================

    const user = new User({
      name: normalizedName,
      email: normalizedEmail,
      password,
      role: userRole,
    });

    // Password is automatically hashed
    // by the User model pre-save middleware.
    await user.save();

    // ==========================================
    // Generate Token
    // ==========================================

    const token = generateToken(user);

    // ==========================================
    // Response
    // ==========================================

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    // MongoDB duplicate key protection
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    next(error);
  }
};

// ==========================================
// POST /auth/login
// Login User
// ==========================================

exports.login = async (req, res, next) => {
  try {
    const {
      email,
      password,
    } = req.body;

    // ==========================================
    // Required Fields
    // ==========================================

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    // ==========================================
    // Normalize Email
    // ==========================================

    const normalizedEmail =
      email.trim().toLowerCase();

    // ==========================================
    // Find User
    // ==========================================

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // ==========================================
    // Compare Password
    // ==========================================

    const isPasswordCorrect =
      await user.comparePassword(password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // ==========================================
    // Generate Token
    // ==========================================

    const token = generateToken(user);

    // ==========================================
    // Response
    // ==========================================

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};
// ==========================================
// Password Reset Helpers
// ==========================================

const RESET_CODE_TTL_MINUTES = 15;

const hashResetCode = (code) => {
  return crypto
    .createHash("sha256")
    .update(String(code))
    .digest("hex");
};

const generateResetCode = () => {
  // 6-digit numeric recovery code
  return String(crypto.randomInt(100000, 1000000));
};

// In this student project there is no mail server, so the
// recovery code is returned in the API response and shown in
// the reset dialog. Set RETURN_RESET_CODE=false in .env once a
// real email provider is wired up.
const { isMailConfigured, sendMail } = require("../utils/mailer");

// The code is only returned in the API response for local development
// (no SMTP configured and not production), or when RETURN_RESET_CODE=true
// is set explicitly. In production it is sent by email (SMTP_* in .env).
const shouldReturnResetCode = () => {
  if (process.env.RETURN_RESET_CODE === "true") return true;
  if (process.env.RETURN_RESET_CODE === "false") return false;
  return process.env.NODE_ENV !== "production" && !isMailConfigured();
};

// ==========================================
// POST /auth/forgot-password
// Generate a 6-digit recovery code
// ==========================================

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const user = await User.findOne({
      email: normalizedEmail,
    });

    // Same response whether or not the account exists, so the
    // endpoint cannot be used to discover registered emails.
    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If this email is registered, a recovery code has been generated.",
      });
    }

    const resetCode = generateResetCode();

    user.resetPasswordToken = hashResetCode(resetCode);
    user.resetPasswordExpires = new Date(
      Date.now() + RESET_CODE_TTL_MINUTES * 60 * 1000
    );

    await user.save();

    const response = {
      success: true,
      message: `Recovery code generated. It expires in ${RESET_CODE_TTL_MINUTES} minutes.`,
    };

    if (shouldReturnResetCode()) {
      response.resetToken = resetCode;
      response.message = `Recovery code: ${resetCode} (valid for ${RESET_CODE_TTL_MINUTES} minutes).`;
    } else if (isMailConfigured()) {
      try {
        await sendMail({
          to: user.email,
          subject: "Nuqtat Dam password recovery code",
          text: `Your Nuqtat Dam recovery code is ${resetCode}. It expires in ${RESET_CODE_TTL_MINUTES} minutes. If you did not ask for it, ignore this email.`,
        });
        response.message = "If this email is registered, a recovery code has been sent by email.";
      } catch (mailError) {
        console.error("Recovery email failed:", mailError.message);
        return res.status(502).json({
          success: false,
          message: "Could not send the recovery email. Please try again later.",
        });
      }
    } else {
      response.message = "Password recovery by email is not configured on this server. Contact the administrator.";
    }

    return res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

// ==========================================
// POST /auth/reset-password
// Set a new password with a recovery code
// ==========================================

exports.resetPassword = async (req, res, next) => {
  try {
    const {
      email,
      token,
      newPassword,
    } = req.body;

    if (!email || !token || !newPassword) {
      return res.status(400).json({
        success: false,
        message:
          "Email, recovery code and new password are required",
      });
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password +resetPasswordToken +resetPasswordExpires");

    if (
      !user ||
      !user.resetPasswordToken ||
      !user.resetPasswordExpires
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired recovery code",
      });
    }

    if (new Date(user.resetPasswordExpires).getTime() < Date.now()) {
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;
      await user.save();

      return res.status(400).json({
        success: false,
        message: "Recovery code has expired. Request a new one.",
      });
    }

    if (user.resetPasswordToken !== hashResetCode(token.trim())) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired recovery code",
      });
    }

    // The User model hashes the password before saving.
    user.password = newPassword;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;

    await user.save();

    return res.status(200).json({
      success: true,
      message:
        "Password reset successfully. You can now log in with your new password.",
    });
  } catch (error) {
    next(error);
  }
};
