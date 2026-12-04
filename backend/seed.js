const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);
require("dotenv").config();

const connectDB = require("./config/database");

const Employee = require("./models/Employee");
const LeaveType = require("./models/LeaveType");
const LeavePolicy = require("./models/LeavePolicy");
const LeaveBalance = require("./models/LeaveBalance");
const LeaveRequest = require("./models/LeaveRequest");
const LeaveApproval = require("./models/LeaveApproval");

// ==================================================
// COMMON HELPER FUNCTIONS
// ==================================================

const readCSV = (fileName) => {
    return new Promise((resolve, reject) => {
        const records = [];
        const filePath = path.join(__dirname, "data", fileName);

        const stream = fs.createReadStream(filePath);
        const parser = csv();

        stream.on("error", reject);
        parser.on("error", reject);

        parser.on("data", (row) => records.push(row));
        parser.on("end", () => resolve(records));

        stream.pipe(parser);
    });
};

const clean = (value) => String(value ?? "").trim();

const required = (value, fieldName) => {
    const result = clean(value);

    if (!result) {
        throw new Error(`${fieldName} is required`);
    }

    return result;
};

const parseBoolean = (value, defaultValue = true) => {
    const normalized = clean(value).toLowerCase();

    if (!normalized) return defaultValue;

    return normalized === "true";
};

const parseDate = (value, fieldName) => {
    const dateValue = required(value, fieldName);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
        throw new Error(
            `${fieldName} must use YYYY-MM-DD format`
        );
    }

    const date = new Date(`${dateValue}T00:00:00.000Z`);

    if (date.toISOString().slice(0, 10) !== dateValue) {
        throw new Error(`Invalid date: ${dateValue}`);
    }

    return date;
};

// ==================================================
// 1. IMPORT LEAVE TYPES
// ==================================================

const importLeaveTypes = async () => {
    const rows = await readCSV("leaveTypes.csv");

    for (const row of rows) {
        const name = required(row.name, "Leave type name");
        const annualAllowance = Number(row.annualAllowance);

        if (!Number.isFinite(annualAllowance) || annualAllowance < 0) {
            throw new Error(`Invalid allowance for ${name}`);
        }

        await LeaveType.updateOne(
            { name },
            {
                $set: {
                    name,
                    annualAllowance,
                    description: clean(row.description),
                    isActive: parseBoolean(row.isActive)
                }
            },
            { upsert: true }
        );
    }

    console.log("1. Leave types imported successfully");
};

// ==================================================
// 2. IMPORT EMPLOYEES
// ==================================================

const importEmployees = async () => {
    const rows = await readCSV("employees.csv");

    // First pass: create or update employee records.

    for (const row of rows) {
        const employeeId = required(row.employeeId, "Employee ID");
        const plainPassword = required(
            row.password,
            `Password for ${employeeId}`
        );

        const employeeData = {
            employeeId,
            name: required(row.name, `Name for ${employeeId}`),
            email: required(row.email, `Email for ${employeeId}`).toLowerCase(),
            phone: required(row.phone, `Phone for ${employeeId}`),
            role: required(row.role, `Role for ${employeeId}`).toUpperCase(),
            department: required(
                row.department,
                `Department for ${employeeId}`
            ),
            managerId: null,
            isActive: parseBoolean(row.isActive)
        };

        const existingEmployee = await Employee.findOne({ employeeId })
            .select("+password");

        let shouldHashPassword = true;

        if (existingEmployee?.password) {
            const passwordMatches = await bcrypt.compare(
                plainPassword,
                existingEmployee.password
            );

            shouldHashPassword = !passwordMatches;
        }

        if (shouldHashPassword) {
            employeeData.password = await bcrypt.hash(plainPassword, 12);
        }

        await Employee.updateOne(
            { employeeId },
            { $set: employeeData },
            { upsert: true }
        );
    }

    // Second pass: map manager employee codes to MongoDB ObjectIds.

    const employees = await Employee.find()
        .select("_id employeeId")
        .lean();

    const employeeMap = new Map(
        employees.map((employee) => [
            employee.employeeId,
            employee._id
        ])
    );

    for (const row of rows) {
        const employeeId = required(row.employeeId, "Employee ID");
        const managerCode = clean(row.managerEmployeeId);

        let managerId = null;

        if (managerCode && managerCode.toLowerCase() !== "none") {
            managerId = employeeMap.get(managerCode);

            if (!managerId) {
                throw new Error(
                    `Manager ${managerCode} not found for ${employeeId}`
                );
            }
        }

        await Employee.updateOne(
            { employeeId },
            { $set: { managerId } }
        );
    }

    console.log("2. Employees imported successfully");
};

// ==================================================
// 3. IMPORT LEAVE POLICIES
// ==================================================

const importLeavePolicies = async () => {
    const rows = await readCSV("leavePolicies.csv");

    const leaveTypes = await LeaveType.find()
        .select("_id name")
        .lean();

    const leaveTypeMap = new Map(
        leaveTypes.map((type) => [
            type.name.toLowerCase(),
            type._id
        ])
    );

    for (const row of rows) {
        const policyName = required(row.policyName, "Policy name");
        const leaveTypeName = required(
            row.leaveTypeName,
            `Leave type for ${policyName}`
        );

        const leaveTypeId = leaveTypeMap.get(
            leaveTypeName.toLowerCase()
        );

        if (!leaveTypeId) {
            throw new Error(
                `Leave type "${leaveTypeName}" not found`
            );
        }

        const maxDaysText = clean(row.maxConsecutiveDays);
        const maxConsecutiveDays = maxDaysText
            ? Number(maxDaysText)
            : undefined;

        if (
            maxConsecutiveDays !== undefined &&
            (!Number.isFinite(maxConsecutiveDays) || maxConsecutiveDays < 1)
        ) {
            throw new Error(
                `Invalid maxConsecutiveDays for ${policyName}`
            );
        }

        const isSickPolicy = policyName.toLowerCase().includes("sick");

        await LeavePolicy.updateOne(
            { policyName },
            {
                $set: {
                    policyName,
                    leaveTypeId,
                    description: required(
                        row.description,
                        `Description for ${policyName}`
                    ),
                    maxConsecutiveDays,
                    requiresDocument: isSickPolicy ? false : parseBoolean(
                        row.requiresDocument,
                        false
                    ),
                    documentThreshold: isSickPolicy ? 2 : null,
                    isActive: parseBoolean(row.isActive)
                }
            },
            { upsert: true }
        );
    }

    console.log("3. Leave policies imported successfully");
};

// ==================================================
// COMMON REFERENCE MAPS
// ==================================================

const buildReferenceMaps = async () => {
    const [employees, leaveTypes] = await Promise.all([
        Employee.find().select("_id employeeId").lean(),
        LeaveType.find().select("_id name").lean()
    ]);

    return {
        employeeMap: new Map(
            employees.map((employee) => [
                employee.employeeId,
                employee._id
            ])
        ),

        leaveTypeMap: new Map(
            leaveTypes.map((type) => [
                type.name.toLowerCase(),
                type._id
            ])
        )
    };
};

// ==================================================
// 4. IMPORT LEAVE REQUESTS
// ==================================================

const importLeaveRequests = async () => {
    const rows = await readCSV("leaveRequests.csv");

    const { employeeMap, leaveTypeMap } =
        await buildReferenceMaps();

    for (const row of rows) {
        const requestNumber = required(
            row.requestNumber,
            "Request number"
        );

        const employeeCode = required(
            row.employeeId,
            `Employee for ${requestNumber}`
        );

        const managerCode = required(
            row.managerEmployeeId,
            `Manager for ${requestNumber}`
        );

        const leaveTypeName = required(
            row.leaveTypeName,
            `Leave type for ${requestNumber}`
        );

        const userId = employeeMap.get(employeeCode);
        const managerId = employeeMap.get(managerCode);
        const leaveTypeId = leaveTypeMap.get(
            leaveTypeName.toLowerCase()
        );

        if (!userId) {
            throw new Error(`Employee ${employeeCode} not found`);
        }

        if (!managerId) {
            throw new Error(`Manager ${managerCode} not found`);
        }

        if (!leaveTypeId) {
            throw new Error(`Leave type ${leaveTypeName} not found`);
        }

        const startDate = parseDate(row.startDate, "startDate");
        const endDate = parseDate(row.endDate, "endDate");
        const totalDays = Number(row.totalDays);

        if (endDate < startDate) {
            throw new Error(
                `End date cannot be before start date: ${requestNumber}`
            );
        }

        if (!Number.isInteger(totalDays) || totalDays < 1) {
            throw new Error(`Invalid totalDays for ${requestNumber}`);
        }

        const status = required(
            row.status,
            `Status for ${requestNumber}`
        ).toUpperCase();

        if (!["PENDING", "APPROVED", "REJECTED", "CANCELLED"].includes(status)) {
            throw new Error(
                `Invalid status ${status} for ${requestNumber}`
            );
        }

        await LeaveRequest.updateOne(
            { requestNumber },
            {
                $set: {
                    requestNumber,
                    userId,
                    leaveTypeId,
                    startDate,
                    endDate,
                    totalDays,
                    reason: required(
                        row.reason,
                        `Reason for ${requestNumber}`
                    ),
                    status,
                    managerId
                }
            },
            { upsert: true }
        );
    }

    console.log("4. Leave requests imported successfully");
};

// ==================================================
// 5. IMPORT LEAVE APPROVALS
// ==================================================

const importLeaveApprovals = async () => {
    const rows = await readCSV("leaveApprovals.csv");

    if (rows.length === 0) {
        console.log("5. No approval records found");
        return;
    }

    const { employeeMap } = await buildReferenceMaps();

    const leaveRequests = await LeaveRequest.find()
        .select("_id requestNumber")
        .lean();

    const requestMap = new Map(
        leaveRequests.map((request) => [
            request.requestNumber,
            request._id
        ])
    );

    for (const row of rows) {
        const requestNumber = required(
            row.requestNumber,
            "Approval request number"
        );

        const managerCode = required(
            row.managerEmployeeId,
            `Manager for approval ${requestNumber}`
        );

        const leaveRequestId = requestMap.get(requestNumber);
        const managerId = employeeMap.get(managerCode);

        if (!leaveRequestId) {
            throw new Error(`Request ${requestNumber} not found`);
        }

        if (!managerId) {
            throw new Error(`Manager ${managerCode} not found`);
        }

        const action = required(
            row.action,
            `Action for ${requestNumber}`
        ).toUpperCase();

        if (!["APPROVED", "REJECTED"].includes(action)) {
            throw new Error(
                `Invalid approval action for ${requestNumber}`
            );
        }

        const approvalData = {
            leaveRequestId,
            managerId,
            action,
            comments: clean(row.comments)
        };

        const actionDate = clean(row.actionDate);

        if (actionDate) {
            approvalData.actionDate = parseDate(
                actionDate,
                "actionDate"
            );
        }

        await LeaveApproval.updateOne(
            { leaveRequestId },
            { $set: approvalData },
            { upsert: true }
        );
    }

    console.log("5. Leave approvals imported successfully");
};

// ==================================================
// 6. GENERATE LEAVE BALANCES
// ==================================================

const importLeaveBalances = async () => {
    const employees = await Employee.find({ isActive: true })
        .select("_id employeeId")
        .lean();

    const leaveTypes = await LeaveType.find({ isActive: true })
        .select("_id name annualAllowance")
        .lean();

    const currentYear = new Date().getFullYear();

    const yearStart = new Date(Date.UTC(currentYear, 0, 1));
    const nextYearStart = new Date(Date.UTC(currentYear + 1, 0, 1));

    const approvedLeaves = await LeaveRequest.aggregate([
        {
            $match: {
                status: "APPROVED",
                startDate: {
                    $gte: yearStart,
                    $lt: nextYearStart
                }
            }
        },
        {
            $group: {
                _id: {
                    userId: "$userId",
                    leaveTypeId: "$leaveTypeId"
                },
                usedLeaves: {
                    $sum: "$totalDays"
                }
            }
        }
    ]);

    const usedLeavesMap = new Map(
        approvedLeaves.map((item) => {
            const key =
                `${item._id.userId.toString()}_${item._id.leaveTypeId.toString()}`;

            return [key, item.usedLeaves];
        })
    );

    const operations = [];

    for (const employee of employees) {
        for (const leaveType of leaveTypes) {
            const key =
                `${employee._id.toString()}_${leaveType._id.toString()}`;

            const totalLeaves = Number(leaveType.annualAllowance);
            const usedLeaves = usedLeavesMap.get(key) || 0;
            const availableLeaves = totalLeaves - usedLeaves;

            if (availableLeaves < 0) {
                throw new Error(
                    `Insufficient allowance for ${employee.employeeId} - ${leaveType.name}`
                );
            }

            operations.push({
                updateOne: {
                    filter: {
                        userId: employee._id,
                        leaveTypeId: leaveType._id,
                        year: currentYear
                    },
                    update: {
                        $set: {
                            userId: employee._id,
                            leaveTypeId: leaveType._id,
                            year: currentYear,
                            totalLeaves,
                            usedLeaves,
                            availableLeaves
                        }
                    },
                    upsert: true
                }
            });
        }
    }

    const nextYear = currentYear + 1;

    for (const employee of employees) {
        for (const leaveType of leaveTypes) {
            operations.push({
                updateOne: {
                    filter: {
                        userId: employee._id,
                        leaveTypeId: leaveType._id,
                        year: nextYear
                    },
                    update: {
                        $setOnInsert: {
                            userId: employee._id,
                            leaveTypeId: leaveType._id,
                            year: nextYear,
                            totalLeaves: Number(leaveType.annualAllowance),
                            usedLeaves: 0,
                            availableLeaves: Number(leaveType.annualAllowance)
                        }
                    },
                    upsert: true
                }
            });
        }
    }

    if (operations.length > 0) {
        await LeaveBalance.bulkWrite(operations);
    }

    console.log(
        `6. Leave balances generated for ${currentYear} and ${nextYear}`
    );
};

// ==================================================
// RUN ALL SEEDERS
// ==================================================

const seedData = async () => {
    try {
        await connectDB();

        console.log("Starting database seeding...");

        await importLeaveTypes();
        await importEmployees();
        await importLeavePolicies();
        await importLeaveRequests();
        await importLeaveApprovals();
        await importLeaveBalances();

        console.log("All seed data imported successfully!");
    } catch (error) {
        console.error("Seeding failed:", error);
        process.exitCode = 1;
    } finally {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
            console.log("MongoDB connection closed");
        }
    }
};

seedData();
