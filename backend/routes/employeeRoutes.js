const express = require("express");
const router = express.Router();

const employeeController = require("../controllers/employeeController");

const verifyToken = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorizationMiddleware");

// Create employee (HR / Admin)
router.post(
    "/",
    verifyToken,
    authorize("MANAGE_EMPLOYEES"),
    employeeController.createEmployee
);

// Get all employees (HR / Admin)
router.get(
    "/",
    verifyToken,
    authorize("MANAGE_EMPLOYEES"),
    employeeController.getAllEmployees
);

// Get employee details (HR / Admin)
router.get(
    "/:id",
    verifyToken,
    authorize("MANAGE_EMPLOYEES"),
    employeeController.getEmployeeById
);

// Update employee (HR / Admin)
router.patch(
    "/:id",
    verifyToken,
    authorize("MANAGE_EMPLOYEES"),
    employeeController.updateEmployee
);

// Delete employee (HR / Admin)
router.delete(
    "/:id",
    verifyToken,
    authorize("MANAGE_EMPLOYEES"),
    employeeController.deleteEmployee
);

// Get employee leave balance
router.get(
    "/:id/leave-balance",
    verifyToken,
    authorize("VIEW_OWN_LEAVE"),
    employeeController.getLeaveBalance
);

// Get employee leave history
router.get(
    "/:id/leave-history",
    verifyToken,
    authorize("VIEW_OWN_LEAVE"),
    employeeController.getLeaveHistory
);

module.exports = router;
