const mongoose = require("mongoose");
const Notification = require("../models/notification");

const toDto = (n) => ({
  id: String(n._id),
  requestId: n.requestId ? String(n.requestId) : undefined,
  bloodType: n.bloodType,
  rh: n.rh,
  urgency: n.urgency,
  message: n.message,
  isRead: n.isRead,
  createdAt: n.createdAt,
});

// GET /notifications/me
exports.getMyNotifications = async (req, res, next) => {
  try {
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(100),
      Notification.countDocuments({ userId: req.user.id, isRead: false }),
    ]);
    res.status(200).json({ success: true, unreadCount, notifications: items.map(toDto) });
  } catch (e) { next(e); }
};

// PATCH /notifications/read-all
exports.markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user.id, isRead: false }, { isRead: true });
    res.status(200).json({ success: true, unreadCount: 0 });
  } catch (e) { next(e); }
};

// PATCH /notifications/:id/read
exports.markRead = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id }, { isRead: true }, { new: true });
    if (!n) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true, notification: toDto(n) });
  } catch (e) { next(e); }
};

// DELETE /notifications/me  (clear all)
exports.clearAll = async (req, res, next) => {
  try {
    await Notification.deleteMany({ userId: req.user.id });
    res.status(200).json({ success: true, unreadCount: 0 });
  } catch (e) { next(e); }
};

exports.toDto = toDto;
