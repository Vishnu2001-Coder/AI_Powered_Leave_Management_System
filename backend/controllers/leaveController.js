const mongoose = require("mongoose");

const Employee = require("../models/Employee");
const LeaveType = require("../models/LeaveType");
const LeavePolicy = require("../models/LeavePolicy");
const LeaveBalance = require("../models/LeaveBalance");
const LeaveRequest = require("../models/LeaveRequest");


// Helper 1: Validate MongoDB ID
const validateMongoId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new Error("Invalid ID");
    }
};


// Helper 2: Find employee using MongoDB ID or Employee ID
const findEmployee = async (id) => {
    if (!id || typeof id !== "string") {
        return null;
    }

    const trimmedId = id.trim();

    if (!trimmedId) {
        return null;
    }

    if (mongoose.isValidObjectId(trimmedId)) {
        const employee = await Employee.findById(trimmedId);

        if (employee) {
            return employee;
        }
    }

    return await Employee.findOne({
        employeeId: trimmedId
    });
};


// Helper 3: Calculate total leave days
const calculateTotalDays = (startDate, endDate) => {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
        isNaN(start.getTime()) ||
        isNaN(end.getTime())
    ) {
        throw new Error("Invalid start date or end date");
    }

    if (start > end) {
        throw new Error("End date cannot be before start date");
    }

    const startUTC = Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth(),
        start.getUTCDate()
    );

    const endUTC = Date.UTC(
        end.getUTCFullYear(),
        end.getUTCMonth(),
        end.getUTCDate()
    );

    const totalDays =
        Math.floor(
            (endUTC - startUTC) / (1000 * 60 * 60 * 24)
        ) + 1;

    return totalDays;
};


// Helper 4: Validate leave application
const validateLeaveApplication = async (
    userId,
    leaveTypeId,
    totalDays,
    startDate,
    medicalCertificateUrl
) => {

    // 1. Validate employee
    const employee = await findEmployee(userId);

    if (!employee || !employee.isActive) {
        throw new Error("Employee not found or inactive");
    }

    // 2. Validate manager assignment
    if (!employee.managerId) {
        throw new Error("No manager assigned to this employee");
    }

    // 3. Validate leave type ID
    validateMongoId(leaveTypeId);

    const leaveType = await LeaveType.findOne({
        _id: leaveTypeId,
        isActive: true
    });

    if (!leaveType) {
        throw new Error("Invalid or inactive leave type");
    }

    // 4. Find active leave policy
    const policy = await LeavePolicy.findOne({
        leaveTypeId: leaveType._id,
        isActive: true
    });

    if (!policy) {
        throw new Error("No active policy found for this leave type");
    }

    // 5. Maximum consecutive days validation
    if (
        policy.maxConsecutiveDays != null &&
        totalDays > policy.maxConsecutiveDays
    ) {
        throw new Error(
            `Maximum consecutive leave allowed is ${policy.maxConsecutiveDays} days`
        );
    }

    const isDocumentRequired = (policy, leaveType, totalDays) => {
        const name = leaveType.name?.trim().toLowerCase();
        const threshold = policy.documentThreshold;

        if (name === "sick leave" || threshold != null) {
            const limit = threshold ?? 2;
            return totalDays > limit;
        }

        return policy.requiresDocument === true;
    };

    // 6. Document validation
    if (isDocumentRequired(policy, leaveType, totalDays) && !medicalCertificateUrl) {
        throw new Error(
            "Medical certificate URL is required for sick leave exceeding 2 days"
        );
    }

    // 7. Leave balance validation
    const year = new Date(startDate).getUTCFullYear();

    let balance = await LeaveBalance.findOne({
        userId: employee._id,
        leaveTypeId: leaveType._id,
        year
    });

    if (!balance) {
        balance = await initializeMissingBalance(employee, leaveType, year);
    }

    if (!balance) {
        throw new Error(
            `No valid leave balance exists for ${leaveType.name} in ${year}. Please contact HR.`
        );
    }

    if (balance.availableLeaves < totalDays) {
        throw new Error("Insufficient leave balance");
    }

    return {
        employee,
        leaveType,
        policy
    };
};

const initializeMissingBalance = async (employee, leaveType, year) => {
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const nextYearStart = new Date(Date.UTC(year + 1, 0, 1));

    const approved = await LeaveRequest.aggregate([
        { $match: { userId: employee._id, leaveTypeId: leaveType._id, status: "APPROVED", startDate: { $gte: yearStart, $lt: nextYearStart } } },
        { $group: { _id: null, usedLeaves: { $sum: "$totalDays" } } }
    ]);

    const usedLeaves = approved[0]?.usedLeaves || 0;
    const totalLeaves = Number(leaveType.annualAllowance);

    if (!Number.isFinite(totalLeaves) || totalLeaves < 0 || usedLeaves > totalLeaves) {
        return null;
    }

    return LeaveBalance.create({
        userId: employee._id,
        leaveTypeId: leaveType._id,
        year,
        totalLeaves,
        usedLeaves,
        availableLeaves: totalLeaves - usedLeaves
    });
};


// Helper 5: Check whether user is HR or Admin
const isHRorAdmin = (req) => {
    const role = req.user?.role?.toUpperCase();
    const department = req.user?.department?.toUpperCase();
    return role === "ADMIN" || (role === "MANAGER" && department === "HR");
};


// 1. APPLY LEAVE
const applyLeave = async (req, res) => {
    try {

        // Get employee ID from authenticated JWT
        const userId = req.user.id;

        const {
            leaveTypeId,
            startDate,
            endDate,
            reason,
            medicalCertificateUrl
        } = req.body;

        // Required field validation
        if (
            !userId ||
            !leaveTypeId ||
            !startDate ||
            !endDate ||
            !reason ||
            typeof reason !== "string" ||
            !reason.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            });
        }

        // Calculate total leave days
        const totalDays = calculateTotalDays(
            startDate,
            endDate
        );

        // Enforce separate calendar-year leave requests before balance lookup
        if (new Date(startDate).getUTCFullYear() !== new Date(endDate).getUTCFullYear()) {
            return res.status(400).json({
                success: false,
                message: "Please create separate leave requests for different calendar years."
            });
        }

        // Validate employee, leave type, policy and balance
        const { employee, leaveType } =
            await validateLeaveApplication(
                userId,
                leaveTypeId,
                totalDays,
                startDate,
                medicalCertificateUrl
            );

        // Check overlapping leave requests
        const overlappingRequest = await LeaveRequest.findOne({
            userId: employee._id,
            status: {
                $in: ["PENDING", "APPROVED"]
            },
            startDate: {
                $lte: new Date(endDate)
            },
            endDate: {
                $gte: new Date(startDate)
            }
        });

        if (overlappingRequest) {
            return res.status(400).json({
                success: false,
                message: "You already have a leave request for these dates"
            });
        }

        // Create leave request
        const leaveRequest = await LeaveRequest.create({

            requestNumber:
                `LR-${Date.now()}-${Math.floor(Math.random() * 1000)}`,

            userId: employee._id,
            leaveTypeId: leaveType._id,

            startDate,
            endDate,
            totalDays,

            reason: reason.trim(),

            medicalCertificateUrl,

            managerId: employee.managerId,

            status: "PENDING"
        });

        return res.status(201).json({
            success: true,
            message: "Leave request submitted successfully",
            data: leaveRequest
        });

    } catch (error) {

        return res.status(400).json({
            success: false,
            message: error.message
        });

    }
};


// 2. GET MY LEAVE REQUESTS
const getMyLeaveRequests = async (req, res) => {
    try {

        // Employee can only view their own leave requests
        if (
            String(req.user.employeeId) !==
            String(req.params.employeeId)
        ) {
            return res.status(403).json({
                success: false,
                message: "You cannot access another employee's leave requests"
            });
        }

        // Find employee using authenticated MongoDB ID
        const employee = await findEmployee(req.user.id);

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        const requests = await LeaveRequest.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .populate("managerId", "employeeId name")
            .sort({
                createdAt: -1
            });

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


// 3. GET LEAVE REQUEST BY ID
const getLeaveRequestById = async (req, res) => {
    try {

        validateMongoId(req.params.id);

        const request = await LeaveRequest.findById(req.params.id)
            .populate("userId", "employeeId name email")
            .populate("leaveTypeId", "name")
            .populate("managerId", "employeeId name");

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Leave request not found"
            });
        }

        // Check whether logged-in user owns this request
        const isOwner =
            String(request.userId?._id) === String(req.user.id);

        // Check HR/Admin access
        const isHROrAdmin = isHRorAdmin(req);

        // Check whether logged-in manager is assigned to this request
        const isAssignedManager =
            String(request.managerId?._id) === String(req.user.id);

        if (!isOwner && !isHROrAdmin && !isAssignedManager) {
            return res.status(403).json({
                success: false,
                message: "You cannot access this leave request"
            });
        }

        return res.status(200).json({
            success: true,
            data: request
        });

    } catch (error) {

        return res.status(400).json({
            success: false,
            message: error.message
        });

    }
};


// 4. UPDATE LEAVE REQUEST
const updateLeaveRequest = async (req, res) => {
    try {

        validateMongoId(req.params.id);

        const request = await LeaveRequest.findById(req.params.id);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Leave request not found"
            });
        }

        // Only the owner can update their leave request
        if (String(request.userId) !== String(req.user.id)) {
            return res.status(403).json({
                success: false,
                message: "You cannot update another employee's leave request"
            });
        }

        if (request.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: "Only pending requests can be updated"
            });
        }

        // Allowed fields
        const allowedFields = [
            "leaveTypeId",
            "startDate",
            "endDate",
            "reason",
            "medicalCertificateUrl"
        ];

        const invalidFields = Object.keys(req.body).filter(
            field => !allowedFields.includes(field)
        );

        if (invalidFields.length > 0) {
            return res.status(400).json({
                success: false,
                message: `Invalid fields: ${invalidFields.join(", ")}`
            });
        }

        // Get existing values or updated values
        const leaveTypeId =
            req.body.leaveTypeId || request.leaveTypeId;

        const startDate =
            req.body.startDate || request.startDate;

        const endDate =
            req.body.endDate || request.endDate;

        const reason =
            req.body.reason ?? request.reason;

        const medicalCertificateUrl =
            req.body.medicalCertificateUrl ?? request.medicalCertificateUrl;

        if (typeof reason !== "string" || !reason.trim()) {
            return res.status(400).json({
                success: false,
                message: "Reason cannot be empty"
            });
        }

        // Calculate total leave days
        const totalDays = calculateTotalDays(
            startDate,
            endDate
        );

        // Enforce separate calendar-year leave requests before update validation
        if (new Date(startDate).getUTCFullYear() !== new Date(endDate).getUTCFullYear()) {
            return res.status(400).json({
                success: false,
                message: "Please create separate leave requests for different calendar years."
            });
        }

        // Validate employee, leave type, policy and balance
        await validateLeaveApplication(
            request.userId.toString(),
            leaveTypeId.toString(),
            totalDays,
            startDate,
            medicalCertificateUrl
        );

        // Check overlapping requests excluding current request
        const overlappingRequest = await LeaveRequest.findOne({

            _id: {
                $ne: request._id
            },

            userId: request.userId,

            status: {
                $in: ["PENDING", "APPROVED"]
            },

            startDate: {
                $lte: new Date(endDate)
            },

            endDate: {
                $gte: new Date(startDate)
            }

        });

        if (overlappingRequest) {
            return res.status(400).json({
                success: false,
                message: "Another leave request already exists for these dates"
            });
        }

        // Update leave request
        request.leaveTypeId = leaveTypeId;
        request.startDate = startDate;
        request.endDate = endDate;
        request.totalDays = totalDays;
        request.reason = reason.trim();
        request.medicalCertificateUrl = medicalCertificateUrl;

        await request.save();

        return res.status(200).json({
            success: true,
            message: "Leave request updated successfully",
            data: request
        });

    } catch (error) {

        return res.status(400).json({
            success: false,
            message: error.message
        });

    }
};


// 5. CANCEL LEAVE REQUEST
const cancelLeaveRequest = async (req, res) => {
    try {

        validateMongoId(req.params.id);

        const request = await LeaveRequest.findById(req.params.id);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Leave request not found"
            });
        }

        // Only the owner can cancel their leave request
        if (String(request.userId) !== String(req.user.id)) {
            return res.status(403).json({
                success: false,
                message: "You cannot cancel another employee's leave request"
            });
        }

        if (request.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: "Only pending requests can be cancelled"
            });
        }

        request.status = "CANCELLED";

        await request.save();

        return res.status(200).json({
            success: true,
            message: "Leave request cancelled successfully",
            data: request
        });

    } catch (error) {

        return res.status(400).json({
            success: false,
            message: error.message
        });

    }
};


// 6. GET ALL LEAVE REQUESTS
const getAllLeaveRequests = async (req, res) => {
    try {

        const leaveRequests = await LeaveRequest.find()
            .populate("userId", "employeeId name email")
            .populate("leaveTypeId", "name")
            .populate("managerId", "employeeId name");

        return res.status(200).json({
            success: true,
            count: leaveRequests.length,
            data: leaveRequests
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};


// 7. GET ACTIVE LEAVE TYPES
const getLeaveTypes = async (req, res) => {
    try {

        const leaveTypes = await LeaveType.find({
            isActive: true
        });

        return res.status(200).json({
            success: true,
            data: leaveTypes
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};


// 8. GET ACTIVE LEAVE POLICIES
const getLeavePolicies = async (req, res) => {
    try {

        const policies = await LeavePolicy.find({
            isActive: true
        }).populate("leaveTypeId", "name");

        return res.status(200).json({
            success: true,
            data: policies
        });

    } catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });

    }
};


// Export controllers
module.exports = {
    applyLeave,
    getAllLeaveRequests,
    getMyLeaveRequests,
    getLeaveRequestById,
    updateLeaveRequest,
    cancelLeaveRequest,
    getLeavePolicies,
    getLeaveTypes
};