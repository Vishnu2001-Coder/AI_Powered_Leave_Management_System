const express = require("express");
require("dotenv").config();                          // For  
const cors = require("cors");
const connectDB = require("./config/database.js");     //
const dns = require ("node:dns");

const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./docs/swagger");

const app = express();

app.use(cors());
app.use(express.json());                //convert json to js 

dns.setServers(["8.8.8.8", "8.8.4.4"]);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
 

// API routes
//app.use(express.static("public"));                                                                                                  // Whci tell the , we have a static front end file inside a Public folder. 
app.use("/auth", require("./routes/authRoutes"));
app.use("/employees", require("./routes/employeeRoutes")); 
app.use("/leaves", require("./routes/leaveRoutes"));
app.use("/manager", require("./routes/managerRoutes"));
app.use("/ai", require("./routes/aiRoutes"));

app.get("/", (req, res) => {
    res.json({
        message: "Leave Management API is running"
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error(err);

    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Internal Server Error"                // Having lots of routs in our application ,so ,if Any Route throwing errr .here it will catch (Global Error)  , using next(err)  
    });
});

const PORT = process.env.PORT || 5000;


  connectDB();
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`http://localhost:${PORT}/`);
    
});













// Note :
// npm start     : To run the server normally (without nodemon):
// npm run seed  : To import/update your CSV files:
// npm run dev   :To start coding (with auto-restart):