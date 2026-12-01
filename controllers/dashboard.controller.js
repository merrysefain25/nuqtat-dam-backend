const User = require("../models/users");
const Donor = require("../models/donor");
const BloodUnit = require("../models/bloodUnit");
const BloodRequest = require("../models/bloodRequests");

// ======================================================
// GET /dashboard/summary
// Statistics used by the admin dashboard
// ======================================================

exports.getDashboardSummary = async (req, res, next) => {
  try {
    // Keep unit statuses accurate before counting.
    // A unit stays Available through its whole expiration day:
    // expire only units whose expiration date is before today.
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    await BloodUnit.updateMany(
      {
        status: { $in: ["Available", "Reserved"] },
        expirationDate: { $lt: startOfToday },
      },
      {
        $set: {
          status: "Expired",
          releasedBy: null,
        },
      }
    );

    const [
      totalUsers,
      totalDonors,
      totalBloodUnits,
      availableBloodUnits,
      expiredBloodUnits,
      totalRequests,
      pendingRequests,
      matchedRequests,
      completedRequests,
      cancelledRequests,
      emergencyRequests,
      eligibleDonors,
      availableDonors,
    ] = await Promise.all([
      User.countDocuments(),
      Donor.countDocuments(),
      BloodUnit.countDocuments(),
      BloodUnit.countDocuments({ status: "Available" }),
      BloodUnit.countDocuments({ status: "Expired" }),
      BloodRequest.countDocuments(),
      BloodRequest.countDocuments({ status: "pending" }),
      BloodRequest.countDocuments({ status: "matched" }),
      BloodRequest.countDocuments({ status: "completed" }),
      BloodRequest.countDocuments({ status: "cancelled" }),
      BloodRequest.countDocuments({ urgency: "emergency" }),
      Donor.countDocuments({ eligibilityStatus: "Eligible" }),
      Donor.countDocuments({
        eligibilityStatus: "Eligible",
        availabilityStatus: "Available",
      }),
    ]);

    // ==================================================
    // Available units grouped by blood type and Rh
    // ==================================================

    const distribution = await BloodUnit.aggregate([
      { $match: { status: "Available" } },
      {
        $group: {
          _id: {
            bloodType: "$bloodType",
            rh: "$rh",
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.bloodType": 1, "_id.rh": 1 } },
    ]);

    const bloodUnitDistribution = distribution.map((item) => ({
      bloodType: item._id.bloodType,
      rh: item._id.rh,
      count: item.count,
    }));

    const totalAvailable = bloodUnitDistribution.reduce(
      (sum, item) => sum + item.count,
      0
    );

    return res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalDonors,
        eligibleDonors,
        availableDonors,
        totalBloodUnits,
        availableBloodUnits,
        expiredBloodUnits,
        totalAvailable,
        totalRequests,
        pendingRequests,
        matchedRequests,
        completedRequests,
        cancelledRequests,
        emergencyRequests,
        completionRate: totalRequests
          ? Math.round((completedRequests / totalRequests) * 100)
          : 0,
        bloodUnitDistribution,
        distribution: bloodUnitDistribution,
      },
    });
  } catch (error) {
    next(error);
  }
};
