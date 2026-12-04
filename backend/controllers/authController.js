const bcrypt = require("bcryptjs");
const Employee = require("../models/Employee");
const jwt = require("jsonwebtoken");

// POST /auth/login
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        // 1. Validate input
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        // 2. Find active employee
        const employee = await Employee.findOne({
            email: email.trim().toLowerCase(),
            isActive: true
        })
            .select("+password")
            .populate("managerId", "employeeId name");

        // 3. Verify credentials
        if (
            !employee ||
            !(await bcrypt.compare(password, employee.password))
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        // 4. Normalize role and department
        const role = employee.role?.toUpperCase();
        const department = employee.department?.toUpperCase();

        const isAdmin = role === "ADMIN";
        const isManager = role === "MANAGER";
        const isHRManager = isManager && department === "HR";
        const isITManager = isManager && department === "IT";

        // 5. Generate JWT token
        const token = jwt.sign(
            {
                id: employee._id,
                employeeId: employee.employeeId,
                email: employee.email,
                role,
                department
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "1d"
            }
        );

        // 6. Generate permissions
        // Basic employee permissions for every user
        const permissions = [
            "APPLY_LEAVE",
            "VIEW_OWN_LEAVE",
            "UPDATE_OWN_LEAVE",
            "CANCEL_OWN_LEAVE",
            "VIEW_LEAVE_TYPES",
            "VIEW_LEAVE_POLICIES"
        ];

        // IT Manager and Admin permissions
        if (isITManager || isAdmin) {
            permissions.push(
                "VIEW_TEAM_LEAVES",
                "APPROVE_LEAVE",
                "REJECT_LEAVE",
                "VIEW_TEAM_DASHBOARD"
            );
        }

        // HR Manager and Admin permissions
        if (isHRManager || isAdmin) {
            permissions.push(
                "MANAGE_EMPLOYEES",
                "VIEW_ALL_LEAVE_REQUESTS",
                "MANAGE_LEAVE_TYPES",
                "MANAGE_LEAVE_POLICIES"
            );
        }

        // 7. Assign workspaces
        const workspaces = ["EMPLOYEE"];

        if (isITManager) {
            workspaces.push("MANAGER");
        }

        if (isHRManager) {
            workspaces.push("HR");
        }

        if (isAdmin) {
            workspaces.push("ADMIN");
        }

        // 8. Return login response
        return res.status(200).json({
            success: true,
            message: `Welcome, ${employee.name}!`,
            token,

            user: {
                _id: employee._id,
                employeeId: employee.employeeId,
                name: employee.name,
                email: employee.email,
                role,
                department,
                manager: employee.managerId || null
            },

            permissions,
            workspaces
        });

    } catch (error) {
        console.error("Login Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error."
        });
    }
};
