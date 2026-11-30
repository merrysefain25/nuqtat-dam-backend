const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const USER_ROLES = ["donor", "requester", "admin"];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [50, "Name cannot exceed 50 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please enter a valid email address",
      ],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },

    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: `Role must be one of: ${USER_ROLES.join(", ")}`,
      },
      default: "requester",
      required: true,
    },

    // ======================================================
    // Password Reset (forgot password flow)
    // The code is stored hashed, never in plain text.
    // ======================================================

    resetPasswordToken: {
      type: String,
      default: null,
      select: false,
    },

    resetPasswordExpires: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ======================================================
// Hash Password Before Save
// ======================================================

userSchema.pre("save", async function (next) {
  try {
    // Do not hash password again if it was not modified
    if (!this.isModified("password")) {
      return next();
    }

    const salt = await bcrypt.genSalt(10);

    this.password = await bcrypt.hash(
      this.password,
      salt
    );

    next();
  } catch (error) {
    next(error);
  }
});

// ======================================================
// Compare Password
// ======================================================

userSchema.methods.comparePassword = async function (
  candidatePassword
) {
  // Password is not selected from the database
  if (!this.password) {
    throw new Error(
      "Password is not available for comparison"
    );
  }

  return bcrypt.compare(
    candidatePassword,
    this.password
  );
};

module.exports = mongoose.model("User", userSchema);