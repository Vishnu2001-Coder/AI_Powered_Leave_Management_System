const mongoose = require("mongoose");

const Employee = require("../models/Employee");
const LeaveRequest = require("../models/LeaveRequest");
const LeaveBalance = require("../models/LeaveBalance");
const LeaveApproval = require("../models/LeaveApproval");

// Find the currently authenticated manager/admin
const getAuthenticatedManager = async (req) => {
    if (!req.user?.id || !mongoose.isValidObjectId(req.user.id)) {
        return null;
    }

    const manager = await Employee.findById(req.user.id);

    if (!manager || !manager.isActive) {
        return null;
    }

    if (!["MANAGER", "ADMIN"].includes(manager.role?.toUpperCase())) {
        return null;
    }

    return manager;
};

// Check whether the authenticated user is allowed to access
// the manager identified in the URL.
const validateManagerAccess = async (req, manager) => {
    const isAdmin = req.user.role?.toUpperCase() === "ADMIN";

    if (isAdmin) {
        return true;
    }

    return String(manager._id) === String(req.user.id);
};

// 1. GET PENDING LEAVE REQUESTS
exports.getPendingRequests = async (req, res) => {
    try {
        const manager = await getAuthenticatedManager(req);

        if (!manager) {
            return res.status(403).json({
                success: false,
                message: "Manager access required"
            });
        }

        const requestedManager = await Employee.findOne({
            $or: [
                { _id: mongoose.isValidObjectId(req.params.managerId)
                    ? req.params.managerId
                    : null },
                { employeeId: req.params.managerId }
            ]
        });

        if (!requestedManager) {
            return res.status(404).json({
                success: false,
                message: "Manager not found"
            });
        }

        const allowed = await validateManagerAccess(
            req,
            requestedManager
        );

        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: "You cannot access another manager's requests"
            });
        }

        const requests = await LeaveRequest.find({
            managerId: requestedManager._id,
            status: "PENDING"
        })
            .populate("userId", "employeeId name email department")
            .populate("leaveTypeId", "name")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: requests.length,
            data: requests
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// 2. APPROVE LEAVE REQUEST
exports.approveLeaveRequest = async (req, res) => {
    let request = null;
    let approval = null;
    let balance = null;
    let balanceUpdated = false;

    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave request ID"
            });
        }

        // Identify the logged-in manager/admin from JWT
        const actor = await getAuthenticatedManager(req);

        if (!actor) {
            return res.status(403).json({
                success: false,
                message: "Manager access required"
            });
        }

        const isAdmin = actor.role?.toUpperCase() === "ADMIN";

        // Find a pending request assigned to this manager.
        // Admin can approve any pending request.
        const requestFilter = {
            _id: req.params.id,
            status: "PENDING"
        };

        if (!isAdmin) {
            requestFilter.managerId = actor._id;
        }

        request = await LeaveRequest.findOne(requestFilter);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Pending leave request not found or not assigned to you"
            });
        }

        // Check and deduct leave balance first
        const year = new Date(request.startDate).getFullYear();

        balance = await LeaveBalance.findOneAndUpdate(
            {
                userId: request.userId,
                leaveTypeId: request.leaveTypeId,
                year,
                availableLeaves: {
                    $gte: request.totalDays
                }
            },
            {
                $inc: {
                    availableLeaves: -request.totalDays,
                    usedLeaves: request.totalDays
                }
            },
            { new: true }
        );

        if (!balance) {
            return res.status(400).json({
                success: false,
                message: "Insufficient leave balance"
            });
        }

        balanceUpdated = true;

        // Update leave request
        request.status = "APPROVED";
        await request.save();

        // Create approval history using authenticated user ID
        approval = await LeaveApproval.create({
            leaveRequestId: request._id,
            managerId: actor._id,
            action: "APPROVED",
            comments: req.body.comments || "Approved. Enjoy your leave."
        });

        return res.status(200).json({
            success: true,
            message: "Leave request approved successfully",
            data: {
                leaveRequest: request,
                approval,
                updatedBalance: balance
            }
        });

    } catch (error) {
        // Roll back changes if a later operation fails
        if (approval) {
            await LeaveApproval.deleteOne({ _id: approval._id });
        }

        if (request && request.status === "APPROVED") {
            request.status = "PENDING";
            await request.save();
        }

        if (balanceUpdated && balance && request) {
            await LeaveBalance.updateOne(
                { _id: balance._id },
                {
                    $inc: {
                        availableLeaves: request.totalDays,
                        usedLeaves: -request.totalDays
                    }
                }
            );
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// 3. REJECT LEAVE REQUEST
exports.rejectLeaveRequest = async (req, res) => {
    let request = null;
    let approval = null;

    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave request ID"
            });
        }

        const actor = await getAuthenticatedManager(req);

        if (!actor) {
            return res.status(403).json({
                success: false,
                message: "Manager access required"
            });
        }

        const isAdmin = actor.role?.toUpperCase() === "ADMIN";

        const requestFilter = {
            _id: req.params.id,
            status: "PENDING"
        };

        if (!isAdmin) {
            requestFilter.managerId = actor._id;
        }

        request = await LeaveRequest.findOne(requestFilter);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Pending leave request not found or not assigned to you"
            });
        }

        // Create approval history using authenticated user ID
        approval = await LeaveApproval.create({
            leaveRequestId: request._id,
            managerId: actor._id,
            action: "REJECTED",
            comments: req.body.comments || "Leave request rejected"
        });

        request.status = "REJECTED";
        await request.save();

        return res.status(200).json({
            success: true,
            message: "Leave request rejected successfully",
            data: {
                leaveRequest: request,
                approval
            }
        });

    } catch (error) {
        if (approval) {
            await LeaveApproval.deleteOne({ _id: approval._id });
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// 4. MANAGER DASHBOARD
exports.getDashboard = async (req, res) => {
    try {
        const manager = await getAuthenticatedManager(req);

        if (!manager) {
            return res.status(403).json({
                success: false,
                message: "Manager access required"
            });
        }

        const requestedManager = await Employee.findOne({
            $or: [
                { _id: mongoose.isValidObjectId(req.params.managerId)
                    ? req.params.managerId
                    : null },
                { employeeId: req.params.managerId }
            ]
        });

        if (!requestedManager) {
            return res.status(404).json({
                success: false,
                message: "Manager not found"
            });
        }

        const allowed = await validateManagerAccess(
            req,
            requestedManager
        );

        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: "You cannot access another manager's dashboard"
            });
        }

        const managerId = requestedManager._id;

        const [
            totalRequests,
            pendingRequests,
            approvedRequests,
            rejectedRequests,
            cancelledRequests,
            teamMembers,
            recentRequests
        ] = await Promise.all([
            LeaveRequest.countDocuments({ managerId }),

            LeaveRequest.countDocuments({
                managerId,
                status: "PENDING"
            }),

            LeaveRequest.countDocuments({
                managerId,
                status: "APPROVED"
            }),

            LeaveRequest.countDocuments({
                managerId,
                status: "REJECTED"
            }),

            LeaveRequest.countDocuments({
                managerId,
                status: "CANCELLED"
            }),

            Employee.countDocuments({ managerId, isActive: true }),

            LeaveRequest.find({ managerId })
                .populate("userId", "employeeId name department")
                .populate("leaveTypeId", "name")
                .sort({ createdAt: -1 })
                .limit(8)
                .select("requestNumber startDate endDate totalDays status reason createdAt userId leaveTypeId")
        ]);

        return res.status(200).json({
            success: true,
            data: {
                manager: {
                    employeeId: requestedManager.employeeId,
                    name: requestedManager.name
                },
                totalRequests,
                pendingRequests,
                approvedRequests,
                rejectedRequests,
                cancelledRequests,
                teamMembers,
                recentRequests
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};