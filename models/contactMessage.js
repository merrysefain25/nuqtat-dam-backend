const mongoose = require("mongoose");

// Message sent from the public Contact page. Admins read it in the Admin Portal.
const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"],
    },
    message: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

module.exports =
  mongoose.models.ContactMessage || mongoose.model("ContactMessage", contactMessageSchema);
