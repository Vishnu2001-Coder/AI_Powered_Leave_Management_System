const mongoose = require("mongoose");

const leaveTypeSchema = new mongoose.Schema(                      //mongoose automattically generates the ID
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        annualAllowance: {
            type: Number,
            required: true,
            min: 0
        },

        description: {
            type: String,
            trim: true
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("LeaveType", leaveTypeSchema);
