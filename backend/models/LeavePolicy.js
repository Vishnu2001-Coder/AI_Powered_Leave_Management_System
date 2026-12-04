const mongoose = require("mongoose");

const leavePolicySchema = new mongoose.Schema(                      //mongoose automattically generates the ID
    {
        policyName: {
            type: String,
            required: true,
            trim: true
        },

        leaveTypeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "LeaveType",
            required: true
        },

        description: {
            type: String,
            required: true,
            trim: true
        },

        maxConsecutiveDays: {
            type: Number,
            min: 1
        },

        requiresDocument: {
            type: Boolean,
            default: false
        },

        isActive: {
            type: Boolean,
            default: true
        },

        documentThreshold: {
            type: Number,
            min: 0,
            default: null
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("LeavePolicy", leavePolicySchema);
