const express = require("express");
const rateLimit = require("express-rate-limit");
const auth = require("../middlewares/auth");
const { requireRole } = require("../middlewares/rbac");
const c = require("../controllers/public.controller");

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.CONTACT_RATE_LIMIT_MAX || 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many messages. Please try again later." },
});

router.get("/stats", c.getPublicStats);
router.post("/contact", contactLimiter, c.createContactMessage);

router.get("/contact-messages", auth, requireRole("admin"), c.listContactMessages);
router.patch("/contact-messages/:id/read", auth, requireRole("admin"), c.markContactRead);
router.delete("/contact-messages/:id", auth, requireRole("admin"), c.deleteContactMessage);

module.exports = router;
