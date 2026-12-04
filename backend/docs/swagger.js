
const swaggerJsdoc = require("swagger-jsdoc");
const path = require("path");

const options = {
    definition: {
        openapi: "3.0.0",

        info: {
            title: "AI-Powered Leave Management System API",
            version: "1.0.0",
            description: "API documentation for Employee, Leave, Manager and AI modules"
        },

        servers: [
            {
                url: "http://localhost:8080",
                description: "Local Development Server"
            }
        ],

        tags: [
            { name: "Employee", description: "Employee management APIs" },
            { name: "Leave", description: "Leave management APIs" },
            { name: "Manager", description: "Manager approval APIs" },
            { name: "AI", description: "AI-powered leave management APIs" }
        ]
    },

    apis: [
        path.join(__dirname, "../routes/*.js")
    ]
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
