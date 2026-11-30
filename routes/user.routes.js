const express = require("express");
const router = express.Router();

const auth = require("../middlewares/auth");
const { requireRole, ownerOrAdmin } = require("../middlewares/rbac");
const {
  createUser,
  getAllUsers,
  getMe,
  updateMe,
  getUserById,
  updateUser,
  deleteUser,
} = require("../controllers/user.controller");

// POST /users -> Admin only (create a user)
router.post("/", auth, requireRole("admin"), createUser);

// GET /users -> Admin only
router.get("/", auth, requireRole("admin"), getAllUsers);

// GET /users/me -> Get current logged-in user profile
router.get("/me", auth, getMe);

// PUT /users/me -> Update current logged-in user profile
router.put("/me", auth, updateMe);

// GET /users/:id -> Admin OR the user himself
router.get("/:id", auth, ownerOrAdmin, getUserById);

// PUT /users/:id -> Admin OR the user himself
router.put("/:id", auth, ownerOrAdmin, updateUser);

// DELETE /users/:id -> Admin only
router.delete("/:id", auth, requireRole("admin"), deleteUser);

module.exports = router;