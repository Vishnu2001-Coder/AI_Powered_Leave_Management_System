
const mongoose = require("mongoose");

const leaveBalanceSchema = new mongoose.Schema(
    {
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

        year: {
            type: Number,
            required: true
        },

        totalLeaves: {
            type: Number,
            required: true,
            min: 0
        },

        usedLeaves: {
            type: Number,
            default: 0,
            min: 0
        },

        availableLeaves: {
            type: Number,
            required: true,
            min: 0
        }
    },
    { timestamps: true }                                              //Audit field -> createdAt , updatedAt
);

// One balance record per employee, leave type and year                              
leaveBalanceSchema.index(
    { userId: 1, leaveTypeId: 1, year: 1 },                                       //Acts like a Composite Key , If we define the unique along with the attribute , Each Attribute should not be reapeat , Only one emp Id should we Store thats why. 
    { unique: true }
);

module.exports = mongoose.model("LeaveBalance", leaveBalanceSchema);
