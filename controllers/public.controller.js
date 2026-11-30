const mongoose = require("mongoose");
const Donor = require("../models/donor");
const BloodRequest = require("../models/bloodRequests");
const ContactMessage = require("../models/contactMessage");

// GET /public/stats  - real counts for the login / register pages (no auth)
exports.getPublicStats = async (req, res, next) => {
  try {
    const [donors, requests, fulfilled] = await Promise.all([
      Donor.countDocuments({}),
      BloodRequest.countDocuments({}),
      BloodRequest.countDocuments({ status: "completed" }),
    ]);
    res.status(200).json({ success: true, stats: { donors, requests, fulfilled } });
  } catch (e) { next(e); }
};

// POST /public/contact
exports.createContactMessage = async (req, res, next) => {
  try {
    const { name, email, message } = req.body || {};
    const n = typeof name === "string" ? name.trim() : "";
    const e = typeof email === "string" ? email.trim() : "";
    const m = typeof message === "string" ? message.trim() : "";
    if (n.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || m.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Please enter your name, a valid email and a message of at least 5 characters.",
      });
    }
    const doc = await ContactMessage.create({
      name: n,
      email: e,
      message: m,
    });
    res.status(201).json({ success: true, message: "Message sent. Thank you.", id: String(doc._id) });
  } catch (e) {
    if (e.name === "ValidationError") {
      const first = Object.values(e.errors)[0];
      return res.status(400).json({ success: false, message: first ? first.message : "Invalid message." });
    }
    next(e);
  }
};

// GET /public/contact-messages  (admin)
exports.listContactMessages = async (req, res, next) => {
  try {
    const items = await ContactMessage.find({}).sort({ createdAt: -1 }).limit(200);
    res.status(200).json({
      success: true,
      unreadCount: items.filter((m) => !m.isRead).length,
      messages: items.map((m) => ({
        id: String(m._id), name: m.name, email: m.email, message: m.message,
        isRead: m.isRead, createdAt: m.createdAt,
      })),
    });
  } catch (e) { next(e); }
};

// PATCH /public/contact-messages/:id/read  (admin)
exports.markContactRead = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID." });
    }
    const m = await ContactMessage.findByIdAndUpdate(req.params.id, { isRead: true }, { new: true });
    if (!m) return res.status(404).json({ success: false, message: "Message not found." });
    res.status(200).json({ success: true });
  } catch (e) { next(e); }
};

// DELETE /public/contact-messages/:id  (admin)
exports.deleteContactMessage = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid message ID." });
    }
    const m = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!m) return res.status(404).json({ success: false, message: "Message not found." });
    res.status(200).json({ success: true });
  } catch (e) { next(e); }
};
