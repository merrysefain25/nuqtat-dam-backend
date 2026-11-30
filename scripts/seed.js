// ======================================================
// Demo data seed
// Creates the three demo accounts used by the login page
// (admin / donor / requester) plus sample data.
//
// Usage: npm run seed
// Safe to run more than once - existing records are reused.
// ======================================================

require("dotenv").config();

const mongoose = require("mongoose");

const User = require("../models/users");
const Donor = require("../models/donor");
const BloodUnit = require("../models/bloodUnit");
const BloodRequest = require("../models/bloodRequests");

const DEMO_PASSWORD = "password123";

const demoUsers = [
  {
    name: "System Admin",
    email: "admin@nuqatdam.com",
    role: "admin",
  },
  {
    name: "Demo Donor",
    email: "donor@nuqatdam.com",
    role: "donor",
    donor: {
      lastDonationDaysAgo: 90,
      bloodType: "O",
      rh: "Negative",
      availabilityStatus: "Available",
    },
  },
  {
    name: "Demo Requester",
    email: "requester@nuqatdam.com",
    role: "requester",
  },
  {
    name: "Sara Ahmed",
    email: "sara@nuqatdam.com",
    role: "donor",
    donor: {
      bloodType: "A",
      rh: "Positive",
      availabilityStatus: "Available",
    },
  },
  {
    name: "Omar Khaled",
    email: "omar@nuqatdam.com",
    role: "donor",
    donor: {
      bloodType: "B",
      rh: "Positive",
      availabilityStatus: "Available",
    },
  },
  {
    name: "Nour Hassan",
    email: "nour@nuqatdam.com",
    role: "donor",
    donor: {
      bloodType: "AB",
      rh: "Positive",
      availabilityStatus: "Available",
    },
  },
];

const daysFromNow = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};

const seed = async () => {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "true") {
    console.error("Refusing to seed demo accounts with NODE_ENV=production (they use a public password). Use `npm run create-admin` instead, or set ALLOW_SEED=true on purpose.");
    process.exit(1);
  }

  if (!process.env.MONGO_URL) {
    console.error("ERROR: MONGO_URL is not defined");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URL);
  console.log(`MongoDB connected: ${mongoose.connection.host}`);

  // ==================================================
  // Users and donor profiles
  // ==================================================

  const usersByEmail = {};

  for (const demo of demoUsers) {
    let user = await User.findOne({ email: demo.email });

    if (!user) {
      user = await User.create({
        name: demo.name,
        email: demo.email,
        password: DEMO_PASSWORD,
        role: demo.role,
      });
      console.log(`Created user: ${demo.email} (${demo.role})`);
    } else {
      console.log(`User already exists: ${demo.email}`);
    }

    usersByEmail[demo.email] = user;

    if (demo.donor) {
      const existingDonor = await Donor.findOne({
        userId: user._id,
      });

      if (!existingDonor) {
        await Donor.create({
          userId: user._id,
          bloodType: demo.donor.bloodType,
          rh: demo.donor.rh,
          lastDonationDate: demo.donor.lastDonationDaysAgo ? new Date(Date.now() - demo.donor.lastDonationDaysAgo * 86400000) : null,
          eligibilityStatus: "Eligible",
          availabilityStatus: demo.donor.availabilityStatus,
        });
        console.log(
          `Created donor profile: ${demo.donor.bloodType}${demo.donor.rh === "Positive" ? "+" : "-"} for ${demo.email}`
        );
      }
    }
  }

  // ==================================================
  // Blood units
  // ==================================================

  const unitCount = await BloodUnit.countDocuments();

  if (unitCount === 0) {
    const units = [
      { bloodType: "A", rh: "Positive", collectionDate: daysFromNow(-5), expirationDate: daysFromNow(30) },
      { bloodType: "A", rh: "Negative", collectionDate: daysFromNow(-3), expirationDate: daysFromNow(32) },
      { bloodType: "B", rh: "Positive", collectionDate: daysFromNow(-7), expirationDate: daysFromNow(28) },
      { bloodType: "O", rh: "Positive", collectionDate: daysFromNow(-2), expirationDate: daysFromNow(33) },
      { bloodType: "O", rh: "Negative", collectionDate: daysFromNow(-10), expirationDate: daysFromNow(25) },
      { bloodType: "AB", rh: "Positive", collectionDate: daysFromNow(-1), expirationDate: daysFromNow(34) },
    ];

    await BloodUnit.insertMany(
      units.map((unit) => ({ ...unit, status: "Available" }))
    );
    console.log(`Created ${units.length} blood units`);
  } else {
    console.log(`Blood units already exist (${unitCount})`);
  }

  // ==================================================
  // Blood requests
  // ==================================================

  const requester = usersByEmail["requester@nuqatdam.com"];
  const requestCount = await BloodRequest.countDocuments();

  if (requestCount === 0 && requester) {
    await BloodRequest.insertMany([
      {
        userId: requester._id,
        bloodType: "A",
        rh: "Positive",
        urgency: "emergency",
        status: "pending",
      },
      {
        userId: requester._id,
        bloodType: "O",
        rh: "Negative",
        urgency: "normal",
        status: "matched",
      },
    ]);
    console.log("Created 2 blood requests");
  } else {
    console.log(`Blood requests already exist (${requestCount})`);
  }

  console.log("\nDemo accounts (password: password123)");
  console.log("  admin@nuqatdam.com      (admin)");
  console.log("  donor@nuqatdam.com      (donor)");
  console.log("  requester@nuqatdam.com  (requester)");

  await mongoose.disconnect();
  console.log("\nSeed finished.");
};

seed().catch(async (error) => {
  console.error("Seed failed:", error.message);
  await mongoose.disconnect();
  process.exit(1);
});
