
const express = require("express");
const router = express.Router();

const managerController = require("../controllers/managerController");

const verifyToken = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorizationMiddleware");

// Get pending leave requests assigned to a manager
router.get(
    "/pending-requests/:managerId",
    verifyToken,
    authorize("VIEW_TEAM_LEAVES"),
    managerController.getPendingRequests
);

// Approve leave request
router.patch(
    "/:id/approve",
    verifyToken,
    authorize("APPROVE_LEAVE"),
    managerController.approveLeaveRequest
);

// Reject leave request
router.patch(
    "/:id/reject",
    verifyToken,
    authorize("REJECT_LEAVE"),
    managerController.rejectLeaveRequest
);

// Get manager dashboard
router.get(
    "/:managerId/dashboard",
    verifyToken,
    authorize("VIEW_TEAM_DASHBOARD"),
    managerController.getDashboard
);

module.exports = router;
