const mongoose = require("mongoose");

const connectDB = async () => {
    try {
        console.log("inside try");  
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB connected successfully");
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        
    }
};

module.exports = connectDB;       //Custom Module
