
const mongoose = require("mongoose");

const leaveRequestSchema = new mongoose.Schema(
    {
        requestNumber: {
            type: String,
            required: true,
            unique: true
        },

        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: true
        },

        leaveTypeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "LeaveType",
            required: true
        },

        startDate: {
            type: Date,
            required: true
        },

        endDate: {
            type: Date,
            required: true
        },

        totalDays: {
            type: Number,
            required: true,
            min: 1
        },

        reason: {
            type: String,
            required: true,
            trim: true
        },

        status: {
            type: String,
            enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
            default: "PENDING"
        },

        managerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Employee",
            required: true
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("LeaveRequest", leaveRequestSchema);
