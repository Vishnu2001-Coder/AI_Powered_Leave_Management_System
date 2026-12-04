const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const validator = require("validator");

const Employee = require("../models/Employee");
const LeaveBalance = require("../models/LeaveBalance");
const LeaveRequest = require("../models/LeaveRequest");


// --------------------------------------------------
// COMMON HELPERS
// --------------------------------------------------

// Check whether the logged-in user is HR or Admin
const isHRorAdmin = (req) => {
    const role = req.user?.role?.toUpperCase();
    const department = req.user?.department?.toUpperCase();
    return role === "ADMIN" || (role === "MANAGER" && department === "HR");
};


// Check whether the logged-in user is Admin
const isAdmin = (req) => {
    return req.user?.role?.toUpperCase() === "ADMIN";
};


// Validate MongoDB ObjectId
const validateMongoId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw new Error("Invalid employee ID");
    }
};


// Find employee using MongoDB ID or business employeeId
const findEmployee = async (id) => {
    if (typeof id !== "string" || !id.trim()) {
        return null;
    }

    const value = id.trim();

    if (mongoose.isValidObjectId(value)) {
        const employee = await Employee.findById(value);

        if (employee) {
            return employee;
        }
    }

    return Employee.findOne({ employeeId: value });
};


// Validate employee input
const validateEmployee = (employee, index) => {
    const requiredFields = [
        "employeeId",
        "name",
        "email",
        "phone",
        "password",
        "department"
    ];

    for (const field of requiredFields) {
        if (
            employee[field] === undefined ||
            employee[field] === null ||
            typeof employee[field] !== "string" ||
            employee[field].trim() === ""
        ) {
            throw new Error(
                `Record ${index + 1}: ${field} is required`
            );
        }
    }

    if (!validator.isEmail(employee.email.trim())) {
        throw new Error(
            `Record ${index + 1}: Invalid email format`
        );
    }

    const allowedDomains = [
        "gmail.com",
        "yahoo.com",
        "outlook.com",
        "hotmail.com"
    ];

    const emailDomain = employee.email
        .trim()
        .toLowerCase()
        .split("@")[1];

    if (!allowedDomains.includes(emailDomain)) {
        throw new Error(
            `Record ${index + 1}: Invalid or unsupported email domain`
        );
    }

    if (!/^[6-9]\d{9}$/.test(employee.phone.trim())) {
        throw new Error(
            `Record ${index + 1}: Invalid Indian mobile number`
        );
    }

    if (employee.password.length < 8) {
        throw new Error(
            `Record ${index + 1}: Password must contain at least 8 characters`
        );
    }

    const allowedRoles = ["EMPLOYEE", "MANAGER", "ADMIN"];

    if (
        employee.role !== undefined &&
        !allowedRoles.includes(employee.role.toUpperCase())
    ) {
        throw new Error(
            `Record ${index + 1}: Invalid employee role`
        );
    }

    if (
        employee.isActive !== undefined &&
        typeof employee.isActive !== "boolean"
    ) {
        throw new Error(
            `Record ${index + 1}: isActive must be true or false`
        );
    }
};


// Find and validate manager using business employeeId
const getManagerId = async (managerEmployeeId) => {
    if (
        managerEmployeeId === undefined ||
        managerEmployeeId === null ||
        managerEmployeeId === "" ||
        (
            typeof managerEmployeeId === "string" &&
            managerEmployeeId.trim().toLowerCase() === "none"
        )
    ) {
        return null;
    }

    if (typeof managerEmployeeId !== "string") {
        throw new Error("Manager employee ID must be a string");
    }

    const manager = await Employee.findOne({
        employeeId: managerEmployeeId.trim(),
        isActive: true
    });

    if (!manager) {
        throw new Error(
            `Active manager ${managerEmployeeId} not found`
        );
    }

    if (
        manager.role !== "MANAGER" &&
        manager.role !== "ADMIN"
    ) {
        throw new Error(
            `${managerEmployeeId} is not a manager`
        );
    }

    return manager._id;
};


// --------------------------------------------------
// 1. GET ALL EMPLOYEES
// --------------------------------------------------

exports.getAllEmployees = async (req, res) => {
    try {
        const employees = await Employee.find()
            .select("-password")
            .populate("managerId", "employeeId name");

        return res.status(200).json({
            success: true,
            count: employees.length,
            data: employees
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// --------------------------------------------------
// 2. GET EMPLOYEE BY BUSINESS EMPLOYEE ID
// --------------------------------------------------

exports.getEmployeeById = async (req, res) => {
    try {
        const employee = await Employee.findOne({
            employeeId: req.params.id
        })
            .select("-password")
            .populate("managerId", "employeeId name");

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: employee
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// --------------------------------------------------
// 3. CREATE EMPLOYEE - SINGLE OR BULK
// --------------------------------------------------

exports.createEmployee = async (req, res) => {
    try {
        const input = req.body;

        const employees = Array.isArray(input)
            ? input
            : [input];

        if (
            employees.length === 0 ||
            employees.some(
                employee =>
                    !employee ||
                    typeof employee !== "object" ||
                    Array.isArray(employee)
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid employee object(s) are required"
            });
        }

        // Validate every employee record
        employees.forEach((employee, index) => {
            validateEmployee(employee, index);
        });

        // Normalize input values
        const normalizedEmployees = employees.map(employee => ({
            ...employee,
            employeeId: employee.employeeId.trim(),
            name: employee.name.trim(),
            email: employee.email.trim().toLowerCase(),
            phone: employee.phone.trim(),
            department: employee.department.trim().toUpperCase(),
            role: (employee.role || "EMPLOYEE").toUpperCase()
        }));

        // HR must not create Admin or HR accounts
        if (!isAdmin(req)) {
            const privilegedEmployee = normalizedEmployees.some(
                employee =>
                    employee.role === "ADMIN" ||
                    employee.department === "HR"
            );

            if (privilegedEmployee) {
                return res.status(403).json({
                    success: false,
                    message: "Only Admin can create Admin or HR accounts"
                });
            }
        }

        // Check duplicate IDs within the request
        const employeeIds = normalizedEmployees.map(
            employee => employee.employeeId
        );

        const emails = normalizedEmployees.map(
            employee => employee.email
        );

        if (new Set(employeeIds).size !== employeeIds.length) {
            throw new Error("Duplicate employeeId in request");
        }

        if (new Set(emails).size !== emails.length) {
            throw new Error("Duplicate email in request");
        }

        // Check existing employees
        const existingEmployees = await Employee.find({
            $or: [
                { employeeId: { $in: employeeIds } },
                { email: { $in: emails } }
            ]
        }).select("employeeId email");

        if (existingEmployees.length > 0) {
            throw new Error(
                "Employee ID or email already exists"
            );
        }

        // Hash passwords and create employee documents
        const employeeDocs = await Promise.all(
            normalizedEmployees.map(async employee => {
                const hashedPassword = await bcrypt.hash(
                    employee.password,
                    12
                );

                return new Employee({
                    employeeId: employee.employeeId,
                    name: employee.name,
                    email: employee.email,
                    phone: employee.phone,
                    password: hashedPassword,
                    role: employee.role,
                    department: employee.department,
                    managerId: null,
                    isActive: employee.isActive ?? true
                });
            })
        );

        // Map employees in the same bulk request
        const managerMap = new Map();

        employeeDocs.forEach(doc => {
            managerMap.set(doc.employeeId, doc);
        });

        // Assign managers
        for (let i = 0; i < normalizedEmployees.length; i++) {
            const managerEmployeeId =
                normalizedEmployees[i].managerEmployeeId;

            if (
                managerEmployeeId === undefined ||
                managerEmployeeId === null ||
                (
                    typeof managerEmployeeId === "string" &&
                    (
                        managerEmployeeId.trim() === "" ||
                        managerEmployeeId.trim().toLowerCase() === "none"
                    )
                )
            ) {
                employeeDocs[i].managerId = null;
                continue;
            }

            if (typeof managerEmployeeId !== "string") {
                throw new Error(
                    `Record ${i + 1}: Manager employee ID must be a string`
                );
            }

            const managerIdText = managerEmployeeId.trim();

            let manager = managerMap.get(managerIdText);

            if (!manager) {
                manager = await Employee.findOne({
                    employeeId: managerIdText,
                    isActive: true
                });
            }

            if (!manager) {
                throw new Error(
                    `Manager ${managerIdText} not found or inactive`
                );
            }

            if (
                manager.role !== "MANAGER" &&
                manager.role !== "ADMIN"
            ) {
                throw new Error(
                    `${managerIdText} is not a manager`
                );
            }

            if (
                manager._id.toString() ===
                employeeDocs[i]._id.toString()
            ) {
                throw new Error(
                    "Employee cannot be their own manager"
                );
            }

            employeeDocs[i].managerId = manager._id;
        }

        // Validate documents before insertion
        await Promise.all(
            employeeDocs.map(employee => employee.validate())
        );

        // Insert employees
        const createdEmployees = await Employee.insertMany(
            employeeDocs,
            { ordered: true }
        );

        // Return employees without passwords
        const result = await Employee.find({
            _id: {
                $in: createdEmployees.map(employee => employee._id)
            }
        })
            .select("-password")
            .populate("managerId", "employeeId name");

        return res.status(201).json({
            success: true,
            message: "Employee(s) created successfully",
            count: result.length,
            data: result
        });

    } catch (error) {
        const status = error.code === 11000 ? 409 : 400;

        return res.status(status).json({
            success: false,
            message:
                error.code === 11000
                    ? "Employee ID or email already exists"
                    : error.message
        });
    }
};


// --------------------------------------------------
// 4. UPDATE EMPLOYEE
// --------------------------------------------------

exports.updateEmployee = async (req, res) => {
    try {
        const employee = await Employee.findOne({
            employeeId: req.params.id
        });

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        const updates = { ...req.body };

        const allowedFields = [
            "name",
            "email",
            "phone",
            "password",
            "role",
            "department",
            "managerEmployeeId",
            "isActive"
        ];

        const invalidFields = Object.keys(updates).filter(
            field => !allowedFields.includes(field)
        );

        if (invalidFields.length > 0) {
            throw new Error(
                `Fields cannot be updated: ${invalidFields.join(", ")}`
            );
        }

        if (Object.keys(updates).length === 0) {
            throw new Error(
                "At least one field is required to update"
            );
        }

        // Validate empty values
        for (const [field, value] of Object.entries(updates)) {
            if (field === "managerEmployeeId") {
                continue;
            }

            if (
                value === null ||
                (
                    typeof value === "string" &&
                    value.trim() === ""
                )
            ) {
                throw new Error(
                    `${field} cannot be empty or null`
                );
            }
        }

        // Normalize and validate role
        if (updates.role !== undefined) {
            if (typeof updates.role !== "string") {
                throw new Error("Role must be a string");
            }

            updates.role = updates.role.trim().toUpperCase();

            if (
                !["EMPLOYEE", "MANAGER", "ADMIN"].includes(updates.role)
            ) {
                throw new Error("Invalid employee role");
            }
        }

        // Normalize and validate department
        if (updates.department !== undefined) {
            if (typeof updates.department !== "string") {
                throw new Error("Department must be a string");
            }

            updates.department = updates.department.trim().toUpperCase();

            if (!updates.department) {
                throw new Error("Department cannot be empty");
            }
        }

        // HR cannot promote users to Admin or assign HR department
        if (!isAdmin(req)) {
            if (
                updates.role === "ADMIN" ||
                updates.department === "HR"
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Only Admin can assign Admin role or HR department"
                });
            }
        }

        // Validate email
        if (updates.email !== undefined) {
            if (typeof updates.email !== "string") {
                throw new Error("Email must be a string");
            }

            updates.email = updates.email.trim().toLowerCase();

            if (!validator.isEmail(updates.email)) {
                throw new Error("Invalid email format");
            }

            const allowedDomains = [
                "gmail.com",
                "yahoo.com",
                "outlook.com",
                "hotmail.com"
            ];

            const emailDomain = updates.email.split("@")[1];

            if (!allowedDomains.includes(emailDomain)) {
                throw new Error("Email domain is not allowed");
            }

            const existingEmail = await Employee.findOne({
                email: updates.email,
                _id: { $ne: employee._id }
            });

            if (existingEmail) {
                throw new Error("Email already exists");
            }
        }

        // Validate name
        if (updates.name !== undefined) {
            if (typeof updates.name !== "string") {
                throw new Error("Name must be a string");
            }

            updates.name = updates.name.trim();

            if (!updates.name) {
                throw new Error("Name cannot be empty");
            }
        }

        // Validate phone
        if (updates.phone !== undefined) {
            if (
                typeof updates.phone !== "string" ||
                !/^[6-9]\d{9}$/.test(updates.phone.trim())
            ) {
                throw new Error("Invalid Indian mobile number");
            }

            updates.phone = updates.phone.trim();
        }

        // Hash updated password
        if (updates.password !== undefined) {
            if (
                typeof updates.password !== "string" ||
                updates.password.length < 8
            ) {
                throw new Error(
                    "Password must contain at least 8 characters"
                );
            }

            updates.password = await bcrypt.hash(
                updates.password,
                12
            );
        }

        // Validate active status
        if (
            updates.isActive !== undefined &&
            typeof updates.isActive !== "boolean"
        ) {
            throw new Error("isActive must be true or false");
        }

        // Update manager assignment
        if (updates.managerEmployeeId !== undefined) {
            const managerId = await getManagerId(
                updates.managerEmployeeId
            );

            if (
                managerId &&
                managerId.toString() === employee._id.toString()
            ) {
                throw new Error(
                    "Employee cannot be their own manager"
                );
            }

            updates.managerId = managerId;

            delete updates.managerEmployeeId;
        }

        // Prevent an employee from being their own manager
        Object.assign(employee, updates);

        await employee.save();

        const result = await Employee.findById(employee._id)
            .select("-password")
            .populate("managerId", "employeeId name");

        return res.status(200).json({
            success: true,
            message: "Employee updated successfully",
            data: result
        });

    } catch (error) {
        const status = error.code === 11000 ? 409 : 400;

        return res.status(status).json({
            success: false,
            message:
                error.code === 11000
                    ? "Employee ID or email already exists"
                    : error.message
        });
    }
};


// --------------------------------------------------
// 5. DELETE EMPLOYEE
// --------------------------------------------------

exports.deleteEmployee = async (req, res) => {
    try {
        const employee = await Employee.findOne({
            employeeId: req.params.id
        });

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        // Prevent deleting an employee who has subordinates
        const hasSubordinates = await Employee.exists({
            managerId: employee._id,
            isActive: true
        });

        if (hasSubordinates) {
            return res.status(400).json({
                success: false,
                message: "Cannot delete an employee who has assigned employees"
            });
        }

        // Preserve employee records referenced by leave data
        const hasLeaveRequests = await LeaveRequest.exists({
            userId: employee._id
        });

        const hasLeaveBalances = await LeaveBalance.exists({
            userId: employee._id
        });

        if (hasLeaveRequests || hasLeaveBalances) {
            return res.status(409).json({
                success: false,
                message: "Employee has leave records or balances. Deactivate the employee instead of deleting."
            });
        }

        await Employee.findByIdAndDelete(employee._id);

        return res.status(200).json({
            success: true,
            message: "Employee deleted successfully"
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// --------------------------------------------------
// 6. GET LEAVE BALANCE
// URL: /employees/:id/leave-balance
// :id = business employeeId, for example EMP001
// --------------------------------------------------

exports.getLeaveBalance = async (req, res) => {
    try {
        const requestedEmployeeId = req.params.id;

        // Allow employee to view own balance.
        // HR/Admin can view another employee's balance.
        const isOwner =
            String(req.user.employeeId) ===
            String(requestedEmployeeId);

        if (!isOwner && !isHRorAdmin(req)) {
            return res.status(403).json({
                success: false,
                message: "You cannot access another employee's leave balance"
            });
        }

        const employee = await Employee.findOne({
            employeeId: requestedEmployeeId
        });

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        const balances = await LeaveBalance.find({
            userId: employee._id
        }).populate(
            "leaveTypeId",
            "name annualAllowance"
        );

        return res.status(200).json({
            success: true,
            count: balances.length,
            data: balances
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};


// --------------------------------------------------
// 7. GET LEAVE HISTORY
// URL: /employees/:id/leave-history
// :id = MongoDB Employee _id
// --------------------------------------------------

exports.getLeaveHistory = async (req, res) => {
    try {
        validateMongoId(req.params.id);

        // Allow employee to view own history.
        // HR/Admin can view another employee's history.
        const isOwner =
            String(req.user.id) ===
            String(req.params.id);

        if (!isOwner && !isHRorAdmin(req)) {
            return res.status(403).json({
                success: false,
                message: "You cannot access another employee's leave history"
            });
        }

        const employee = await Employee.findById(req.params.id);

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found"
            });
        }

        const leaveRequests = await LeaveRequest.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .populate("managerId", "employeeId name")
            .sort({
                createdAt: -1
            });

        return res.status(200).json({
            success: true,
            count: leaveRequests.length,
            data: leaveRequests
        });

    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};
