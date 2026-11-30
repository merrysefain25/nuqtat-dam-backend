// Creates (or promotes) the first admin account on a fresh / deployed database.
// Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-strong-password' ADMIN_NAME='Your Name' npm run create-admin
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/users");

(async () => {
  const { MONGO_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  const name = process.env.ADMIN_NAME || "Administrator";
  if (!MONGO_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error("Set MONGO_URL, ADMIN_EMAIL and ADMIN_PASSWORD first.");
    process.exit(1);
  }
  if (ADMIN_PASSWORD.length < 8) {
    console.error("ADMIN_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }
  await mongoose.connect(MONGO_URL);
  let user = await User.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (user) {
    user.role = "admin";
    user.password = ADMIN_PASSWORD;
    await user.save();
    console.log(`Updated existing user to admin: ${user.email}`);
  } else {
    user = await User.create({ name, email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: "admin" });
    console.log(`Created admin: ${user.email}`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
