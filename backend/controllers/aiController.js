const gemini = require("../config/gemini");

const Employee = require("../models/Employee");
const LeaveType = require("../models/LeaveType");
const LeavePolicy = require("../models/LeavePolicy");
const LeaveRequest = require("../models/LeaveRequest");
const LeaveBalance = require("../models/LeaveBalance");
const LeaveApproval = require("../models/LeaveApproval");

// =====================================================
// COMMON HELPER FUNCTIONS
// =====================================================

// Call Gemini
const askGemini = async (prompt) => {
    const response = await gemini.models.generateContent({
        model: process.env.GEMINI_MODEL,
        contents: prompt
    });

    return response.text || "";
};

// Remove Markdown JSON fences and parse Gemini JSON
const parseGeminiJSON = (text) => {
    const cleaned = text
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

    return JSON.parse(cleaned);
};

// Validate and normalize a date in YYYY-MM-DD format
const parseDate = (value) => {
    if (typeof value !== "string") return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
    ) {
        return null;
    }

    return date;
};

// Convert date to YYYY-MM-DD
const formatDate = (date) => {
    return new Date(date).toISOString().slice(0, 10);
};

// Calculate inclusive calendar days
const calculateDays = (startDate, endDate) => {
    const difference = endDate.getTime() - startDate.getTime();

    return Math.floor(difference / (1000 * 60 * 60 * 24)) + 1;
};

// Find employee by employeeId
const findEmployee = async (employeeId) => {
    if (!employeeId) return null;

    return Employee.findOne({
        employeeId: employeeId.trim(),
        isActive: true
    }).select("employeeId name email role department managerId isActive");
};

// Find manager and validate role
const findManager = async (managerId) => {
    const manager = await Employee.findOne({
        employeeId: managerId,
        isActive: true
    }).select("employeeId name role department managerId");

    if (!manager) return null;

    if (!["MANAGER", "ADMIN"].includes(manager.role)) {
        return null;
    }

    return manager;
};

// Find active leave type by name
const findLeaveType = async (name) => {
    if (!name) return null;

    const leaveTypes = await LeaveType.find({
        isActive: true
    });

    const normalizedName = name.trim().toLowerCase();

    return leaveTypes.find((leaveType) =>
        leaveType.name.toLowerCase() === normalizedName
    ) || null;
};

// Find active policy for a leave type
const findLeavePolicy = async (leaveTypeId) => {
    return LeavePolicy.findOne({
        leaveTypeId,
        isActive: true
    }).populate("leaveTypeId", "name annualAllowance");
};

// Check whether two date ranges overlap
const datesOverlap = (start1, end1, start2, end2) => {
    return start1 <= end2 && end1 >= start2;
};

// Safely get a leave balance
const getLeaveBalance = async (userId, leaveTypeId, year) => {
    return LeaveBalance.findOne({
        userId,
        leaveTypeId,
        year
    });
};

// =====================================================
// 1. AI POLICY ASSISTANT
// POST /ai/assistant
// =====================================================

exports.askPolicyAssistant = async (req, res) => {
    try {
        const { question } = req.body;

        if (
            typeof question !== "string" ||
            !question.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid question."
            });
        }

        // Get active leave types
        const leaveTypes = await LeaveType.find({
            isActive: true
        }).select("name annualAllowance description");

        // Get active policies
        const leavePolicies = await LeavePolicy.find({
            isActive: true
        }).populate(
            "leaveTypeId",
            "name annualAllowance description"
        );

        if (leavePolicies.length === 0 && leaveTypes.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No active leave policy information found."
            });
        }

        const policyContext = {
            leaveTypes: leaveTypes.map((item) => ({
                name: item.name,
                annualAllowance: item.annualAllowance,
                description: item.description
            })),

            leavePolicies: leavePolicies.map((policy) => ({
                policyName: policy.policyName,
                leaveType: policy.leaveTypeId?.name,
                description: policy.description,
                maxConsecutiveDays: policy.maxConsecutiveDays,
                requiresDocument: policy.requiresDocument
            }))
        };

        const prompt = `
You are an AI Leave Policy Assistant.

Answer the employee's question using ONLY the policy
information provided below.

Rules:
1. Do not invent leave rules.
2. Do not invent notice periods.
3. Do not invent carry-forward rules.
4. Do not assume weekends are excluded.
5. If information is unavailable, clearly say so.
6. Explain the answer in simple professional English.

Leave Policy Information:
${JSON.stringify(policyContext, null, 2)}

Employee Question:
${question.trim()}
`;

        const answer = await askGemini(prompt);

        return res.status(200).json({
            success: true,
            question: question.trim(),
            answer
        });

    } catch (error) {
        console.error("AI Policy Assistant Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate policy answer."
        });
    }
};


// =====================================================
// 2. AI LEAVE SUMMARY
// GET /ai/leave-summary/:employeeId
// =====================================================

exports.generateLeaveSummary = async (req, res) => {
    try {
        const { employeeId } = req.params;

        const employee = await findEmployee(employeeId);

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found."
            });
        }

        // Get all leave requests
        const leaveRequests = await LeaveRequest.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .select(
                "requestNumber startDate endDate totalDays reason status leaveTypeId"
            )
            .sort({ createdAt: -1 });

        // Get all leave balances
        const leaveBalances = await LeaveBalance.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .select("year totalLeaves usedLeaves availableLeaves");

        // Calculate request statistics in Node.js
        const statistics = {
            totalRequests: leaveRequests.length,
            approved: 0,
            pending: 0,
            rejected: 0,
            cancelled: 0
        };

        leaveRequests.forEach((request) => {
            if (statistics[request.status.toLowerCase()] !== undefined) {
                statistics[request.status.toLowerCase()]++;
            }
        });

        // Calculate leave totals in Node.js
        const balanceSummary = leaveBalances.map((balance) => ({
            leaveType: balance.leaveTypeId?.name || "Unknown",
            year: balance.year,
            totalLeaves: balance.totalLeaves,
            usedLeaves: balance.usedLeaves,
            availableLeaves: balance.availableLeaves
        }));

        const totalUsed = leaveBalances.reduce(
            (sum, balance) => sum + balance.usedLeaves,
            0
        );

        const totalAvailable = leaveBalances.reduce(
            (sum, balance) => sum + balance.availableLeaves,
            0
        );

        const summaryData = {
            employee: {
                employeeId: employee.employeeId,
                name: employee.name,
                department: employee.department
            },
            statistics,
            totalUsed,
            totalAvailable,
            balances: balanceSummary
        };

        // Gemini explains calculated facts
        const prompt = `
You are an AI Leave Management Assistant.

Prepare a clear and useful leave summary for the employee.

Use ONLY the calculated information below.

Include:
1. Total leave requests.
2. Approved, pending, rejected and cancelled requests.
3. Leave balance for each leave type and year.
4. Total used leaves.
5. Total available leaves.
6. A short overall summary.

Do not change any numbers.
Do not invent missing information.
Do not treat pending requests as approved.

Employee Leave Information:
${JSON.stringify(summaryData, null, 2)}
`;

        const aiSummary = await askGemini(prompt);

        return res.status(200).json({
            success: true,
            employee: {
                employeeId: employee.employeeId,
                name: employee.name,
                department: employee.department
            },
            statistics,
            totalUsed,
            totalAvailable,
            balances: balanceSummary,
            summary: aiSummary
        });

    } catch (error) {
        console.error("AI Leave Summary Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate leave summary."
        });
    }
};


// =====================================================
// 3. AI SMART LEAVE COMPOSER
// POST /ai/compose-leave
// =====================================================

exports.composeLeaveRequest = async (req, res) => {
    try {
        const { employeeId, message } = req.body;

        if (
            typeof employeeId !== "string" ||
            !employeeId.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Employee ID is required."
            });
        }

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please describe your leave requirement."
            });
        }

        const employee = await findEmployee(employeeId);

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found."
            });
        }

        const leaveTypes = await LeaveType.find({
            isActive: true
        }).select("name");

        const availableLeaveNames = leaveTypes.map(
            (item) => item.name
        );

        const today = formatDate(new Date());

        const prompt = `
You are an AI Smart Leave Request Composer.

Today's date is ${today}.

Extract leave information from the employee's message.

Available leave types:
${JSON.stringify(availableLeaveNames)}

Employee message:
${message.trim()}

Return ONLY valid JSON in this exact structure:

{
    "leaveType": "Exact available leave type name or null",
    "startDate": "YYYY-MM-DD or null",
    "endDate": "YYYY-MM-DD or null",
    "reason": "Extracted reason or null",
    "missingInformation": []
}

Rules:
1. Do not invent dates.
2. Do not invent a reason.
3. Use only the available leave type names.
4. If a date or leave type is unclear, return null.
5. Do not calculate leave balance.
6. Do not submit or save the leave request.
`;

        const aiResponse = await askGemini(prompt);

        let extracted;

        try {
            extracted = parseGeminiJSON(aiResponse);
        } catch (error) {
            extracted = {};
        }

        const naturalText = message.trim().toLowerCase();
        if (!extracted.leaveType) {
            const matchedType = leaveTypes.find((type) => naturalText.includes(type.name.toLowerCase()));
            if (matchedType) extracted.leaveType = matchedType.name;
        }

        if (!extracted.startDate && !extracted.endDate) {
            const explicitDate = message.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
            if (explicitDate) {
                extracted.startDate = explicitDate[1];
                extracted.endDate = explicitDate[1];
            }
        }

        if (!extracted.reason) {
            extracted.reason = null;
        }

        const missingInformation = [];

        let leaveType = null;
        let startDate = null;
        let endDate = null;

        if (extracted.leaveType) {
            leaveType = await findLeaveType(extracted.leaveType);
        }

        if (!leaveType) {
            missingInformation.push("Valid leave type");
        }

        if (extracted.startDate) {
            startDate = parseDate(extracted.startDate);
        }

        if (!startDate) {
            missingInformation.push("Valid start date");
        }

        if (extracted.endDate) {
            endDate = parseDate(extracted.endDate);
        }

        if (!endDate) {
            missingInformation.push("Valid end date");
        }

        if (
            typeof extracted.reason !== "string" ||
            !extracted.reason.trim()
        ) {
            missingInformation.push("Leave reason");
        }

        if (missingInformation.length > 0) {
            return res.status(200).json({
                success: true,
                message: "Please provide the missing leave information.",
                needsMoreInformation: true,
                missingInformation,
                extractedDetails: extracted
            });
        }

        if (endDate < startDate) {
            return res.status(400).json({
                success: false,
                message: "End date cannot be earlier than start date."
            });
        }

        const totalDays = calculateDays(startDate, endDate);
        const year = startDate.getUTCFullYear();

        // Check whether the leave range crosses calendar years
        if (startDate.getUTCFullYear() !== endDate.getUTCFullYear()) {
            return res.status(200).json({
                success: true,
                message: "Please create separate leave requests for different calendar years.",
                needsMoreInformation: true,
                blockingIssues: [
                    "The leave request crosses two calendar years."
                ]
            });
        }

        // Get leave policy
        const policy = await findLeavePolicy(leaveType._id);

        // Get employee balance
        const balance = await getLeaveBalance(
            employee._id,
            leaveType._id,
            year
        );

        const warnings = [];
        const blockingIssues = [];

        if (!balance) {
            blockingIssues.push(
                `No ${leaveType.name} balance record found for ${year}.`
            );
        } else if (totalDays > balance.availableLeaves) {
            blockingIssues.push(
                `Insufficient balance. Available: ${balance.availableLeaves}, requested: ${totalDays}.`
            );
        }

        // Check maximum consecutive days
        if (
            policy?.maxConsecutiveDays &&
            totalDays > policy.maxConsecutiveDays
        ) {
            blockingIssues.push(
                `Exceeds maximum consecutive days. Policy limit: ${policy.maxConsecutiveDays}.`
            );
        }

        // Check overlapping requests by this employee
        const overlappingRequests = await LeaveRequest.find({
            userId: employee._id,
            status: { $in: ["PENDING", "APPROVED"] },
            startDate: { $lte: endDate },
            endDate: { $gte: startDate }
        }).select("requestNumber startDate endDate status");

        if (overlappingRequests.length > 0) {
            blockingIssues.push(
                "You already have a pending or approved leave request for overlapping dates."
            );
        }

        // Check required document
        const requiresDocument = isDocumentRequiredForDraft(policy, leaveType, totalDays);

        if (requiresDocument) {
            warnings.push(
                "Supporting medical documentation is required for this leave type."
            );
        }

        // Check teammates with overlapping leave
        const teamMembers = await Employee.find({
            managerId: employee.managerId,
            isActive: true,
            _id: { $ne: employee._id }
        }).select("_id name");

        let overlappingTeam = [];

        if (teamMembers.length > 0) {
            overlappingTeam = await LeaveRequest.find({
                userId: { $in: teamMembers.map((item) => item._id) },
                status: { $in: ["PENDING", "APPROVED"] },
                startDate: { $lte: endDate },
                endDate: { $gte: startDate }
            })
                .populate("userId", "name employeeId")
                .select("startDate endDate status userId");
        }

        if (overlappingTeam.length > 0) {
            warnings.push(
                `${overlappingTeam.length} teammate(s) have overlapping pending or approved leave.`
            );
        }

        const draft = {
            employeeId: employee.employeeId,
            employeeName: employee.name,

            leaveTypeId: leaveType._id.toString(),
            leaveType: leaveType.name,

            startDate: formatDate(startDate),
            endDate: formatDate(endDate),
            totalDays,
            reason: extracted.reason.trim(),

            year,
            balance: balance ? {
                totalLeaves: balance.totalLeaves,
                usedLeaves: balance.usedLeaves,
                availableLeaves: balance.availableLeaves
            } : null,
            policy: policy ? {
                maxConsecutiveDays: policy.maxConsecutiveDays,
                requiresDocument: policy.requiresDocument
            } : null,

            documentProvided: false,
            requiresDocument,
            warnings,
            blockingIssues,
            readyToSubmit:
                blockingIssues.length === 0 &&
                !requiresDocument
        };

        return res.status(200).json({
            success: true,
            message: draft.readyToSubmit
                ? "Leave draft generated successfully. Review it before submitting."
                : "Leave draft generated, but some issues must be resolved.",
            draft
        });

    } catch (error) {
        console.error("AI Smart Leave Composer Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate leave draft."
        });
    }
};


// =====================================================
// 4. PERSONAL AI LEAVE COPILOT
// POST /ai/chat
// =====================================================

exports.employeeChatAssistant = async (req, res) => {
    try {
        const { employeeId, message } = req.body;

        if (
            typeof employeeId !== "string" ||
            !employeeId.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Employee ID is required."
            });
        }

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter your question."
            });
        }

        const employee = await findEmployee(employeeId);

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee not found."
            });
        }

        // Get employee's leave balances
        const balances = await LeaveBalance.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .select("year totalLeaves usedLeaves availableLeaves");

        // Get employee's leave history
        const requests = await LeaveRequest.find({
            userId: employee._id
        })
            .populate("leaveTypeId", "name")
            .select(
                "requestNumber startDate endDate totalDays status leaveTypeId"
            )
            .sort({ createdAt: -1 })
            .limit(10);

        // Get active leave policies
        const policies = await LeavePolicy.find({
            isActive: true
        }).populate("leaveTypeId", "name");

        // Get approval history for the employee's recent requests
        const requestIds = requests.map((request) => request._id);

        const approvals = await LeaveApproval.find({
            leaveRequestId: { $in: requestIds }
        })
            .populate("managerId", "name employeeId")
            .select("leaveRequestId action comments actionDate")
            .sort({ actionDate: -1 });

        const context = {
            employee: {
                employeeId: employee.employeeId,
                name: employee.name,
                department: employee.department
            },

            balances: balances.map((balance) => ({
                leaveType: balance.leaveTypeId?.name,
                year: balance.year,
                totalLeaves: balance.totalLeaves,
                usedLeaves: balance.usedLeaves,
                availableLeaves: balance.availableLeaves
            })),

            recentRequests: requests.map((request) => ({
                requestNumber: request.requestNumber,
                leaveType: request.leaveTypeId?.name,
                startDate: formatDate(request.startDate),
                endDate: formatDate(request.endDate),
                totalDays: request.totalDays,
                status: request.status
            })),

            approvals: approvals.map((approval) => ({
                requestId: approval.leaveRequestId.toString(),
                action: approval.action,
                comments: approval.comments,
                actionDate: approval.actionDate,
                manager: approval.managerId?.name
            })),

            policies: policies.map((policy) => ({
                policyName: policy.policyName,
                leaveType: policy.leaveTypeId?.name,
                description: policy.description,
                maxConsecutiveDays: policy.maxConsecutiveDays,
                requiresDocument: policy.requiresDocument
            }))
        };

        const prompt = `
You are a Personal AI Leave Copilot for an employee.

Answer the employee's question using the employee information
and leave policies provided below.

You can help with:
1. Available leave balance.
2. Leave request status.
3. Previous leave history.
4. Manager approval comments.
5. Leave policy explanation.
6. General leave-related guidance.

Rules:
- Only discuss this employee's supplied information.
- Do not invent leave balances or request statuses.
- Do not say a pending request is approved.
- Do not promise approval.
- Do not approve or reject leave requests.
- If information is unavailable, say so.
- Use simple, professional English.

Employee Information:
${JSON.stringify(context, null, 2)}

Employee Question:
${message.trim()}
`;

        const answer = await askGemini(prompt);

        return res.status(200).json({
            success: true,
            employee: employee.name,
            question: message.trim(),
            answer
        });

    } catch (error) {
        console.error("Employee AI Copilot Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process your question."
        });
    }
};


// =====================================================
// 5. AI LEAVE REVIEW PANEL
// GET /ai/review/:requestId
// =====================================================

exports.reviewLeaveRequest = async (req, res) => {
    try {
        const { requestId } = req.params;

        // Manager employeeId is supplied through query for now.
        const { managerId } = req.query;

        if (!managerId) {
            return res.status(400).json({
                success: false,
                message: "Manager ID is required."
            });
        }

        const manager = await findManager(managerId);

        if (!manager) {
            return res.status(403).json({
                success: false,
                message: "Valid manager or admin access is required."
            });
        }

        // Find by MongoDB ID or request number
        let request = null;

        if (/^[a-fA-F0-9]{24}$/.test(requestId)) {
            request = await LeaveRequest.findById(requestId);
        }

        if (!request) {
            request = await LeaveRequest.findOne({
                requestNumber: requestId
            });
        }

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Leave request not found."
            });
        }

        // Verify manager ownership
        // Verify manager ownership
        if (
            manager.role !== "ADMIN" &&
            (
                !request.managerId ||
                request.managerId.toString() !== manager._id.toString()
            )
        ) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to review this request."
            });
        }

        if (request.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: `This request is already ${request.status}. Only pending requests can be reviewed.`
            });
        }

        const employee = await Employee.findById(request.userId)
            .select("employeeId name department managerId");

        if (!employee) {
            return res.status(404).json({
                success: false,
                message: "Employee associated with this request was not found."
            });
        }

        const leaveType = await LeaveType.findById(
            request.leaveTypeId
        ).select("name annualAllowance");

        const policy = await findLeavePolicy(request.leaveTypeId);

        const year = request.startDate.getUTCFullYear();

        const balance = await getLeaveBalance(
            employee._id,
            request.leaveTypeId,
            year
        );

        const issues = [];
        const warnings = [];

        if (!balance) {
            issues.push("No leave balance record found for this year.");
        } else if (request.totalDays > balance.availableLeaves) {
            issues.push(
                `Requested ${request.totalDays} days, but only ${balance.availableLeaves} days are available.`
            );
        }

        if (
            policy?.maxConsecutiveDays &&
            request.totalDays > policy.maxConsecutiveDays
        ) {
            issues.push(
                `The request exceeds the policy maximum of ${policy.maxConsecutiveDays} consecutive days.`
            );
        }

        if (isDocumentRequiredForDraft(policy, { name: request.leaveTypeId?.name }, request.totalDays)) {
            warnings.push(
                "Supporting documentation is required by this policy. The current LeaveRequest schema does not store a document reference, so document submission cannot be verified."
            );
        }

        // Check other team members' overlapping leave
        const teamMembers = await Employee.find({
            managerId: request.managerId,
            isActive: true,
            _id: { $ne: employee._id }
        }).select("_id name employeeId");

        const overlappingTeamRequests = await LeaveRequest.find({
            userId: { $in: teamMembers.map((item) => item._id) },
            status: { $in: ["PENDING", "APPROVED"] },
            startDate: { $lte: request.endDate },
            endDate: { $gte: request.startDate }
        })
            .populate("userId", "name employeeId")
            .select("requestNumber startDate endDate status userId");

        if (overlappingTeamRequests.length > 0) {
            warnings.push(
                `${overlappingTeamRequests.length} team member(s) have overlapping pending or approved leave.`
            );
        }

        // Retrieve previous approvals for this request
        const approvalHistory = await LeaveApproval.find({
            leaveRequestId: request._id
        })
            .populate("managerId", "name employeeId")
            .select("action comments actionDate");

        const reviewContext = {
            request: {
                requestNumber: request.requestNumber,
                leaveType: leaveType?.name,
                startDate: formatDate(request.startDate),
                endDate: formatDate(request.endDate),
                totalDays: request.totalDays,
                reason: request.reason,
                status: request.status
            },

            employee: {
                employeeId: employee.employeeId,
                name: employee.name,
                department: employee.department
            },

            balance: balance ? {
                totalLeaves: balance.totalLeaves,
                usedLeaves: balance.usedLeaves,
                availableLeaves: balance.availableLeaves
            } : null,

            policy: policy ? {
                policyName: policy.policyName,
                description: policy.description,
                maxConsecutiveDays: policy.maxConsecutiveDays,
                requiresDocument: policy.requiresDocument
            } : null,

            issues,
            warnings,

            overlappingTeamRequests: overlappingTeamRequests.map((item) => ({
                employee: item.userId?.name,
                requestNumber: item.requestNumber,
                status: item.status,
                startDate: formatDate(item.startDate),
                endDate: formatDate(item.endDate)
            })),

            approvalHistory: approvalHistory.map((item) => ({
                action: item.action,
                comments: item.comments,
                manager: item.managerId?.name,
                actionDate: item.actionDate
            }))
        };

        const prompt = `
You are an AI Leave Request Review Assistant for a manager.

Review the leave request using the supplied information.

Consider:
1. Available leave balance.
2. Leave policy limits.
3. Supporting document requirement.
4. Team leave overlap.
5. Previous approval information.

Rules:
- Do not invent facts.
- Do not automatically approve or reject.
- Do not make a final decision.
- Explain issues and warnings separately.
- If policy information is missing, mention it.
- Treat overlapping team leave as a planning consideration,
  not an automatic reason for rejection.
- Provide a neutral recommendation: REVIEW, or NO_MAJOR_ISSUES_FOUND.

Leave Review Information:
${JSON.stringify(reviewContext, null, 2)}

Return a short, professional review for the manager.
`;

        const aiReview = await askGemini(prompt);

        return res.status(200).json({
            success: true,
            message: "AI leave review generated successfully.",
            manager: manager.name,
            review: {
                requestNumber: request.requestNumber,
                employee: employee.name,
                leaveType: leaveType?.name,
                status: request.status,
                issues,
                warnings,
                overlappingTeamCount: overlappingTeamRequests.length,
                recommendation: issues.length > 0
                    ? "REVIEW"
                    : "NO_MAJOR_ISSUES_FOUND",
                aiReview
            }
        });

    } catch (error) {
        console.error("AI Leave Review Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to review leave request."
        });
    }
};


// =====================================================
// 6. AI WORKFORCE COPILOT
// POST /ai/manager-copilot
// =====================================================

exports.managerWorkforceCopilot = async (req, res) => {
    try {
        const { managerId, question } = req.body;

        if (
            typeof managerId !== "string" ||
            !managerId.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Manager ID is required."
            });
        }

        if (
            typeof question !== "string" ||
            !question.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter your workforce question."
            });
        }

        const manager = await findManager(managerId);

        if (!manager) {
            return res.status(403).json({
                success: false,
                message: "Valid manager or admin access is required."
            });
        }

        // Get manager's team
        const employeeFilter = {
            managerId: manager._id,
            isActive: true
        };

        // Admin can view all active employees
        if (manager.role === "ADMIN") {
            delete employeeFilter.managerId;
        }

        const employees = await Employee.find(employeeFilter)
            .select("employeeId name department role");

        if (employees.length === 0) {
            return res.status(200).json({
                success: true,
                message: "No employees found for this manager.",
                analytics: null,
                answer: "There is no team information available."
            });
        }

        const employeeIds = employees.map((employee) => employee._id);



        // Get team member details
        const teamMemberDetails = employees.map((employee) => ({
            employeeId: employee.employeeId,
            name: employee.name,
            department: employee.department
        }));

        // Get pending and approved leave requests
        const teamRequests = await LeaveRequest.find({
            userId: { $in: employeeIds }
        })
            .populate("userId", "employeeId name department")
            .populate("leaveTypeId", "name")
            .select(
                "requestNumber userId leaveTypeId startDate endDate totalDays status"
            );


        // Get pending requests with employee information
        const pendingRequests = teamRequests
            .filter((request) => request.status === "PENDING")
            .map((request) => ({
                requestNumber: request.requestNumber,
                employeeId: request.userId?.employeeId,
                employeeName: request.userId?.name,
                leaveType: request.leaveTypeId?.name,
                startDate: formatDate(request.startDate),
                endDate: formatDate(request.endDate),
                totalDays: request.totalDays,
                status: request.status
            }));


        // Get approved requests with employee information
        const approvedRequests = teamRequests
            .filter((request) => request.status === "APPROVED")
            .map((request) => ({
                requestNumber: request.requestNumber,
                employeeId: request.userId?.employeeId,
                employeeName: request.userId?.name,
                leaveType: request.leaveTypeId?.name,
                startDate: formatDate(request.startDate),
                endDate: formatDate(request.endDate),
                totalDays: request.totalDays,
                status: request.status
            }));

        // Calculate team statistics in Node.js
        const statistics = {
            totalEmployees: employees.length,
            totalRequests: teamRequests.length,
            approved: 0,
            pending: 0,
            rejected: 0,
            cancelled: 0
        };

        teamRequests.forEach((request) => {
            const status = request.status.toLowerCase();

            if (statistics[status] !== undefined) {
                statistics[status]++;
            }
        });


        // Get current team balances
        const currentYear = new Date().getFullYear();

        const balances = await LeaveBalance.find({
            userId: { $in: employeeIds },
            year: currentYear
        }).populate("leaveTypeId", "name");

        const balanceAnalytics = {};

        balances.forEach((balance) => {
            const leaveType = balance.leaveTypeId?.name || "Unknown";

            if (!balanceAnalytics[leaveType]) {
                balanceAnalytics[leaveType] = {
                    totalLeaves: 0,
                    usedLeaves: 0,
                    availableLeaves: 0
                };
            }

            balanceAnalytics[leaveType].totalLeaves += balance.totalLeaves;
            balanceAnalytics[leaveType].usedLeaves += balance.usedLeaves;
            balanceAnalytics[leaveType].availableLeaves += balance.availableLeaves;
        });

        // Calculate employees currently on approved leave
        const today = new Date();

        const employeesOnLeave = await LeaveRequest.distinct("userId", {
            userId: { $in: employeeIds },
            status: "APPROVED",
            startDate: { $lte: today },
            endDate: { $gte: today }
        });


        const overlapDates = {};

        approvedRequests.forEach((request) => {
            const start = new Date(request.startDate);
            const end = new Date(request.endDate);

            // Count approved leave per calendar date
            for (
                let date = new Date(start);
                date <= end;
                date.setUTCDate(date.getUTCDate() + 1)
            ) {
                const dateKey = formatDate(date);
                overlapDates[dateKey] = (overlapDates[dateKey] || 0) + 1;
            }
        });

        const busiestLeaveDates = Object.entries(overlapDates)
            .filter(([, count]) => count > 1)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([date, employeesOnLeave]) => ({
                date,
                employeesOnLeave
            }));

        const analytics = {
            department: manager.role === "ADMIN"
                ? "All departments"
                : manager.department,

            currentYear,

            statistics,

            employeesCurrentlyOnLeave: employeesOnLeave.length,

            leaveBalanceAnalytics: balanceAnalytics,

            busiestLeaveDates,

            // NEW FIELDS
            teamMembers: teamMemberDetails,

            pendingRequests,

            approvedRequests
        };

        const prompt = `
You are an AI Workforce Copilot for a manager.

Use the calculated team analytics below to answer the manager's question.

You can help with:
1. Team leave trends.
2. Pending leave request workload.
3. Approved and rejected request statistics.
4. Current team availability.
5. Leave balance utilization.
6. Workforce planning suggestions.
7. Identify employees with pending leave requests.
8. Show upcoming approved leave schedules.

Rules:
- Use only the supplied analytics.
- Do not invent employee information.
- Do not invent statistics.
- Do not make approval or rejection decisions.
- Give practical and neutral workforce planning suggestions.
- Clearly state when information is unavailable.

Team Analytics:
${JSON.stringify(analytics, null, 2)}

Manager Question:
${question.trim()}
`;


        const answer = await askGemini(prompt);

        return res.status(200).json({
            success: true,
            manager: manager.name,
            analytics,
            question: question.trim(),
            answer
        });

    } catch (error) {
        console.error("AI Workforce Copilot Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to generate workforce insights."
        });
    }
};

const isDocumentRequiredForDraft = (policy, leaveType, totalDays) => {
    const name = leaveType.name?.trim().toLowerCase();
    const threshold = policy?.documentThreshold;
    if (name === "sick leave" || threshold != null) return totalDays > (threshold ?? 2);
    return policy?.requiresDocument === true;
};
