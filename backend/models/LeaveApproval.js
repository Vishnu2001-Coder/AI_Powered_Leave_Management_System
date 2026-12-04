
const mongoose = require("mongoose");

const leaveApprovalSchema = new mongoose.Schema(
    {
        leaveRequestId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "LeaveRequest",
            required: true
        },

        managerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: true
        },

        action: {
            type: String,
            enum: ["APPROVED", "REJECTED"],
            required: true
        },

        comments: {
            type: String,
            trim: true
        },

        actionDate: {                    // when the manager , approved or Reject that time this one will be craete
            type: Date,
            default: Date.now
        }
    }
);

module.exports = mongoose.model("LeaveApproval", leaveApprovalSchema);
