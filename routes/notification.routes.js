const express = require("express");
const router = express.Router();
const auth = require("../middlewares/auth");
const c = require("../controllers/notification.controller");

router.get("/me", auth, c.getMyNotifications);
router.patch("/read-all", auth, c.markAllRead);
router.patch("/:id/read", auth, c.markRead);
router.delete("/me", auth, c.clearAll);

module.exports = router;
