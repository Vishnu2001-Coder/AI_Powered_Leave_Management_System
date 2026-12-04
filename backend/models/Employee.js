
const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema({                                                                                                                          // model have created inside a mongooseSchema  -> Schema called entity

    employeeId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },

    name: {
        type: String,
        required: true,
        trim: true
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        match: [
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            "Please enter a valid email address"
        ]
    },

    phone: {
        type: String,
        required: true,
        match: [
            /^[6-9]\d{9}$/,
            "Please enter a valid Indian mobile number"
        ]
    },

    password: {
        type: String,
        required: true,
        minlength: 8,
        select: false
    },

    role: {
        type: String,
        enum: ["EMPLOYEE", "MANAGER", "ADMIN"],
        default: "EMPLOYEE"
    },

    department: {
        type: String,
        required: true,
        trim: true
    },

    managerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null
    },

    isActive: {
        type: Boolean,
        default: true
    }

}, {
    timestamps: true
});

const Employee = mongoose.model("Employee", employeeSchema);                                                                                   // user for Do Operatoion like create Read Update and delete

module.exports = Employee;
