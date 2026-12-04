
const express = require("express");
const router = express.Router();

const leaveController = require("../controllers/leaveController");

const verifyToken = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorizationMiddleware");

// Apply for leave
router.post(
    "/",
    verifyToken,
    authorize("APPLY_LEAVE"),
    leaveController.applyLeave
);

// Get all leave requests (HR / Admin)
router.get(
    "/",
    verifyToken,
    authorize("VIEW_ALL_LEAVE_REQUESTS"),
    leaveController.getAllLeaveRequests
);

// Get employee's own leave requests
router.get(
    "/my-requests/:employeeId",
    verifyToken,
    authorize("VIEW_OWN_LEAVE"),
    leaveController.getMyLeaveRequests
);

// Get active leave types
router.get(
    "/types",
    verifyToken,
    authorize("VIEW_LEAVE_TYPES"),
    leaveController.getLeaveTypes
);

// Get active leave policies
router.get(
    "/policies",
    verifyToken,
    authorize("VIEW_LEAVE_POLICIES"),
    leaveController.getLeavePolicies
);

// Get leave request by ID
router.get(
    "/:id",
    verifyToken,
    authorize("VIEW_OWN_LEAVE"),
    leaveController.getLeaveRequestById
);

// Update leave request
router.put(
    "/:id",
    verifyToken,
    authorize("UPDATE_OWN_LEAVE"),
    leaveController.updateLeaveRequest
);

// Cancel leave request
router.patch(
    "/:id/cancel",
    verifyToken,
    authorize("CANCEL_OWN_LEAVE"),
    leaveController.cancelLeaveRequest
);

module.exports = router;
