const mongoose = require("mongoose");

// Stored emergency alert for one donor user. Alerts are saved so the donor
// sees them even if they were logged out when the request was created.
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, default: "emergency" },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: "BloodRequest" },
    bloodType: String,
    rh: String,
    urgency: String,
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
