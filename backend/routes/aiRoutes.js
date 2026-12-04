
const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/authMiddleware"); // Import any necessary middleware

const aiController = require("../controllers/aiController");

// =====================================================
// EMPLOYEE DASHBOARD - AI FEATURES
// =====================================================

// 1. AI Policy Assistant
// POST /ai/assistant
router.post(
    "/assistant",
    verifyToken,
    aiController.askPolicyAssistant
);

// 2. AI Leave Summary
// GET /ai/leave-summary/:employeeId
router.get(
    "/leave-summary/:employeeId",
    verifyToken,
    aiController.generateLeaveSummary
);

// 3. AI Smart Leave Composer
// POST /ai/compose-leave
router.post(
    "/compose-leave",
    verifyToken,
    aiController.composeLeaveRequest
);

// 4. Personal AI Leave Copilot
// POST /ai/chat
router.post(
    "/chat",
    verifyToken,
    aiController.employeeChatAssistant
);

// =====================================================
// MANAGER DASHBOARD - AI FEATURES
// =====================================================

// 5. AI Leave Review Panel
// GET /ai/review/:requestId
router.get(
    "/review/:requestId",
    verifyToken,
    aiController.reviewLeaveRequest
);

// 6. AI Workforce Copilot
// POST /ai/manager-copilot
router.post(
    "/manager-copilot",
    verifyToken,
    aiController.managerWorkforceCopilot
);

module.exports = router;
