const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
    try {
        // 1. Get authorization header
        const authHeader = req.headers.authorization;

        // 2. Check whether token exists
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Access token is missing."
            });
        }

        // 3. Extract token
        const token = authHeader.split(" ")[1];

        // 4. Verify and decode JWT
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // 5. Attach decoded information to request
        req.user = decoded;

        // 6. Pass request to next middleware/controller
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token."
        });
    }
};

module.exports = verifyToken;
