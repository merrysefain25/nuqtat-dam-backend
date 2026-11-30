const mongoose = require("mongoose");

const BloodRequest = require("../models/bloodRequests");
const Donor = require("../models/donor");
const Notification = require("../models/notification");
const { eligibleNowFilter } = require("../utils/eligibility");
const { toDto } = require("./notification.controller");
const { emitToUser } = require("../config/socket");

// ======================================================
// Constants
// ======================================================

const BLOOD_TYPES = ["A", "B", "AB", "O"];
const RH_TYPES = ["Positive", "Negative"];
const URGENCY_TYPES = ["normal", "emergency"];

const REQUEST_STATUSES = [
  "pending",
  "matched",
  "completed",
  "cancelled",
];


const ALLOWED_STATUS_TRANSITIONS = {
  pending: ["matched", "cancelled"],
  matched: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};


const isValidStatusTransition = (
  currentStatus,
  newStatus
) => {
  if (currentStatus === newStatus) {
    return true;
  }

  return (
    ALLOWED_STATUS_TRANSITIONS[currentStatus] || []
  ).includes(newStatus);
};

// ======================================================
// ABO Compatibility
// ======================================================

// Compatible donor blood types for each recipient.
//
// Recipient A  <- A, O
// Recipient B  <- B, O
// Recipient AB <- A, B, AB, O
// Recipient O  <- O
const ABO_COMPATIBILITY = {
  A: ["A", "O"],
  B: ["B", "O"],
  AB: ["A", "B", "AB", "O"],
  O: ["O"],
};

// ======================================================
// Helper Functions
// ======================================================

const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

// Trim string values before validation.
const normalizeValue = (value) => {
  return typeof value === "string" ? value.trim() : value;
};

// Normalize blood type.
const normalizeBloodType = (value) => {
  const normalized = normalizeValue(value);

  return typeof normalized === "string"
    ? normalized.toUpperCase()
    : normalized;
};

// Normalize urgency/status.
const normalizeLowerCase = (value) => {
  const normalized = normalizeValue(value);

  return typeof normalized === "string"
    ? normalized.toLowerCase()
    : normalized;
};

const getCompatibleBloodTypes = (bloodType) => {
  return ABO_COMPATIBILITY[bloodType] || [];
};

const getCompatibleRhTypes = (rh) => {
  // Positive recipient can receive Positive or Negative.
  if (rh === "Positive") {
    return ["Positive", "Negative"];
  }

  // Negative recipient should receive Negative only.
  return ["Negative"];
};

const isOwner = (request, userId) => {
  return request.userId.toString() === userId.toString();
};

const isAdmin = (req) => {
  return req.user && req.user.role === "admin";
};

// ======================================================
// POST /blood-requests
// Create Blood Request
// ======================================================

exports.createBloodRequest = async (req, res, next) => {
  try {
    let {
      bloodType,
      rh,
      urgency,
    } = req.body;

    // Normalize input
    bloodType = normalizeBloodType(bloodType);
    rh = normalizeValue(rh);
    urgency = normalizeLowerCase(urgency);

    // --------------------------------------------------
    // Required fields
    // --------------------------------------------------

    if (!bloodType || !rh || !urgency) {
      return res.status(400).json({
        success: false,
        message: "bloodType, rh and urgency are required",
      });
    }

    // --------------------------------------------------
    // Validate blood type
    // --------------------------------------------------

    if (!BLOOD_TYPES.includes(bloodType)) {
      return res.status(400).json({
        success: false,
        message: "bloodType must be A, B, AB or O",
      });
    }

    // --------------------------------------------------
    // Validate RH
    // --------------------------------------------------

    if (!RH_TYPES.includes(rh)) {
      return res.status(400).json({
        success: false,
        message: "rh must be Positive or Negative",
      });
    }

    // --------------------------------------------------
    // Validate urgency
    // --------------------------------------------------

    if (!URGENCY_TYPES.includes(urgency)) {
      return res.status(400).json({
        success: false,
        message: "urgency must be normal or emergency",
      });
    }

    // --------------------------------------------------
    // Create request
    // --------------------------------------------------

    // userId comes from authentication middleware.
    // Never accept userId from req.body.
    const bloodRequest = await BloodRequest.create({
      userId: req.user.id,
      bloodType,
      rh,
      urgency,
      status: "pending",
    });

    // --------------------------------------------------
    // Populate requester information
    // --------------------------------------------------

    const populatedRequest = await BloodRequest.findById(
      bloodRequest._id
    ).populate("userId", "name email role");

    // ==========================================
    // Real-time emergency alert
    // Notify every eligible, available donor whose
    // blood type and Rh are compatible with the request.
    // A notification failure must never break the request.
    // ==========================================

    if (urgency === "emergency") {
      try {
        const compatibleDonors = await Donor.find({
          bloodType: {
            $in: getCompatibleBloodTypes(bloodType),
          },
          rh: {
            $in: getCompatibleRhTypes(rh),
          },
          availabilityStatus: "Available",
          ...eligibleNowFilter(),
        }).select("userId");

        const rhSymbol = rh === "Positive" ? "+" : "-";

        const notification = {
          requestId: String(bloodRequest._id),
          bloodType,
          rh,
          urgency: "emergency",
          message: `Emergency: ${bloodType}${rhSymbol} blood is needed. You are a compatible donor.`,
          createdAt: bloodRequest.createdAt,
        };

        const docs = await Notification.insertMany(
          compatibleDonors.map((donor) => ({
            userId: donor.userId,
            type: "emergency",
            requestId: bloodRequest._id,
            bloodType,
            rh,
            urgency: "emergency",
            message: notification.message,
          }))
        );

        // Live push to donors who are connected right now.
        // Everyone else finds the stored alert when they log in.
        docs.forEach((doc) => {
          emitToUser(doc.userId, "emergency:new-request", {
            ...notification,
            ...toDto(doc),
          });
        });
      } catch (notificationError) {
        console.error(
          "Emergency notification failed:",
          notificationError.message
        );
      }
    }

    return res.status(201).json({
      success: true,
      message: "Blood request created successfully",
      bloodRequest: populatedRequest,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /blood-requests
// Get Blood Requests
// ======================================================

exports.getAllBloodRequests = async (req, res, next) => {
  try {
    // Admin can see all requests.
    // Normal users can only see their own requests.
    const filter = isAdmin(req)
      ? {}
      : { userId: req.user.id };

    const bloodRequests = await BloodRequest.find(filter)
      .populate("userId", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: bloodRequests.length,
      bloodRequests,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /blood-requests/:id
// Get One Blood Request
// ======================================================

exports.getBloodRequestById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood request ID",
      });
    }

    const bloodRequest = await BloodRequest.findById(id)
      .populate("userId", "name email role");

    // Request not found
    if (!bloodRequest) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found",
      });
    }

    // --------------------------------------------------
    // Authorization
    // --------------------------------------------------

    const admin = isAdmin(req);
    const owner = isOwner(
      bloodRequest,
      req.user.id
    );

    if (!admin && !owner) {
      return res.status(403).json({
        success: false,
        message:
          "You can only access your own blood requests",
      });
    }

    return res.status(200).json({
      success: true,
      bloodRequest,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// PUT /blood-requests/:id
// Update Blood Request
// ======================================================

exports.updateBloodRequest = async (req, res, next) => {
  try {
    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood request ID",
      });
    }

    // --------------------------------------------------
    // Find request
    // --------------------------------------------------

    const bloodRequest = await BloodRequest.findById(id);

    if (!bloodRequest) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found",
      });
    }

    // --------------------------------------------------
    // Authorization
    // --------------------------------------------------

    const admin = isAdmin(req);
    const owner = isOwner(
      bloodRequest,
      req.user.id
    );

    if (!admin && !owner) {
      return res.status(403).json({
        success: false,
        message:
          "You can only update your own blood requests",
      });
    }

    // --------------------------------------------------
    // Prevent modification of finished requests
    // --------------------------------------------------

    if (
      ["completed", "cancelled"].includes(
        bloodRequest.status
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Completed or cancelled requests cannot be modified",
      });
    }

    // --------------------------------------------------
    // Get request body
    // --------------------------------------------------

    let {
      bloodType,
      rh,
      urgency,
      status,
    } = req.body;

    // --------------------------------------------------
    // Update Blood Type
    // --------------------------------------------------

    if (bloodType !== undefined) {
      bloodType = normalizeBloodType(bloodType);

      if (!BLOOD_TYPES.includes(bloodType)) {
        return res.status(400).json({
          success: false,
          message:
            "bloodType must be A, B, AB or O",
        });
      }

      bloodRequest.bloodType = bloodType;
    }

    // --------------------------------------------------
    // Update RH
    // --------------------------------------------------

    if (rh !== undefined) {
      rh = normalizeValue(rh);

      if (!RH_TYPES.includes(rh)) {
        return res.status(400).json({
          success: false,
          message:
            "rh must be Positive or Negative",
        });
      }

      bloodRequest.rh = rh;
    }

    // --------------------------------------------------
    // Update Urgency
    // --------------------------------------------------

    if (urgency !== undefined) {
      urgency = normalizeLowerCase(urgency);

      if (!URGENCY_TYPES.includes(urgency)) {
        return res.status(400).json({
          success: false,
          message:
            "urgency must be normal or emergency",
        });
      }

      bloodRequest.urgency = urgency;
    }

    // --------------------------------------------------
    // Update Status
    // --------------------------------------------------

    if (status !== undefined) {
      // Only admin can change status.
      if (!admin) {
        return res.status(403).json({
          success: false,
          message:
            "Only admin can change request status",
        });
      }

      status = normalizeLowerCase(status);

      if (!REQUEST_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid request status",
        });
      }

      if (
        !isValidStatusTransition(
          bloodRequest.status,
          status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from ${bloodRequest.status} to ${status}`,
        });
      }

      bloodRequest.status = status;
    }

    // --------------------------------------------------
    // Save changes
    // --------------------------------------------------

    await bloodRequest.save();

    // --------------------------------------------------
    // Return updated request
    // --------------------------------------------------

    const updatedRequest =
      await BloodRequest.findById(
        bloodRequest._id
      ).populate(
        "userId",
        "name email role"
      );

    return res.status(200).json({
      success: true,
      message:
        "Blood request updated successfully",
      bloodRequest: updatedRequest,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// DELETE /blood-requests/:id
// Delete Blood Request
// ======================================================

exports.deleteBloodRequest = async (req, res, next) => {
  try {
    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid blood request ID",
      });
    }

    // --------------------------------------------------
    // Find request
    // --------------------------------------------------

    const bloodRequest =
      await BloodRequest.findById(id);

    if (!bloodRequest) {
      return res.status(404).json({
        success: false,
        message:
          "Blood request not found",
      });
    }

    // --------------------------------------------------
    // Authorization
    // --------------------------------------------------

    const admin = isAdmin(req);
    const owner = isOwner(
      bloodRequest,
      req.user.id
    );

    if (!admin && !owner) {
      return res.status(403).json({
        success: false,
        message:
          "You can only delete your own blood requests",
      });
    }

    // --------------------------------------------------
    // Prevent deleting finished requests
    // --------------------------------------------------

    if (
      ["completed", "cancelled"].includes(
        bloodRequest.status
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Completed or cancelled requests cannot be deleted",
      });
    }

    // --------------------------------------------------
    // Delete
    // --------------------------------------------------

    await bloodRequest.deleteOne();

    return res.status(200).json({
      success: true,
      message:
        "Blood request deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// ======================================================
// GET /blood-requests/:id/matches
// Find Matching Donors
// ======================================================

exports.getBloodRequestMatches = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid blood request ID",
      });
    }

    // --------------------------------------------------
    // Find blood request
    // --------------------------------------------------

    const bloodRequest =
      await BloodRequest.findById(id);

    if (!bloodRequest) {
      return res.status(404).json({
        success: false,
        message:
          "Blood request not found",
      });
    }

    // --------------------------------------------------
    // Authorization
    // --------------------------------------------------

    const admin = isAdmin(req);
    const owner = isOwner(
      bloodRequest,
      req.user.id
    );

    if (!admin && !owner) {
      return res.status(403).json({
        success: false,
        message:
          "You can only find matches for your own request",
      });
    }

    // --------------------------------------------------
    // Check request status
    // --------------------------------------------------

    if (
      ["completed", "cancelled"].includes(
        bloodRequest.status
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot find donors for a completed or cancelled request",
      });
    }

    // --------------------------------------------------
    // Blood compatibility
    // --------------------------------------------------

    const compatibleBloodTypes =
      getCompatibleBloodTypes(
        bloodRequest.bloodType
      );

    const compatibleRhTypes =
      getCompatibleRhTypes(
        bloodRequest.rh
      );

    // --------------------------------------------------
    // Find matching donors
    // --------------------------------------------------

    const matchingDonors =
      await Donor.find({
        bloodType: {
          $in: compatibleBloodTypes,
        },

        rh: {
          $in: compatibleRhTypes,
        },

        // Donor must be medically eligible (computed from last donation date).
        ...eligibleNowFilter(),

        // Donor must be available.
        availabilityStatus: "Available",
      }).populate(
        "userId",
        "name role"
      );

    // --------------------------------------------------
    // Response
    // --------------------------------------------------

    return res.status(200).json({
      success: true,

      request: {
        id: bloodRequest._id,
        bloodType:
          bloodRequest.bloodType,
        rh:
          bloodRequest.rh,
        urgency:
          bloodRequest.urgency,
        status:
          bloodRequest.status,
      },

      compatibility: {
        bloodTypes:
          compatibleBloodTypes,
        rh:
          compatibleRhTypes,
      },

      count:
        matchingDonors.length,

      donors:
        matchingDonors,
    });
  } catch (error) {
    next(error);
  }
};