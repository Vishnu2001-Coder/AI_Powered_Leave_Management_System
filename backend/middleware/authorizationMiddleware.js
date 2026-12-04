const authorize = (...requiredPermissions) => {
    return (req, res, next) => {
        try {
            // 1. Check whether user is authenticated
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication required."
                });
            }

            // 2. Get user details from JWT
            const role = req.user.role?.toUpperCase();
            const department = req.user.department?.toUpperCase();

            const isAdmin = role === "ADMIN";
            const isManager = role === "MANAGER";
            const isHRManager = isManager && department === "HR";
            const isITManager = isManager && department === "IT";

            // 3. Generate basic employee permissions
            const userPermissions = [
                "APPLY_LEAVE",
                "VIEW_OWN_LEAVE",
                "UPDATE_OWN_LEAVE",
                "CANCEL_OWN_LEAVE",
                "VIEW_LEAVE_TYPES",
                "VIEW_LEAVE_POLICIES"
            ];

            // 4. IT Manager and Admin permissions
            if (isITManager || isAdmin) {
                userPermissions.push(
                    "VIEW_TEAM_LEAVES",
                    "APPROVE_LEAVE",
                    "REJECT_LEAVE",
                    "VIEW_TEAM_DASHBOARD"
                );
            }

            // 5. HR and Admin permissions
            if (isHRManager || isAdmin) {
                userPermissions.push(
                    "MANAGE_EMPLOYEES",
                    "VIEW_ALL_LEAVE_REQUESTS",
                    "MANAGE_LEAVE_TYPES",
                    "MANAGE_LEAVE_POLICIES"
                );
            }

            // 6. Check required permissions
            const hasPermission = requiredPermissions.every(
                permission => userPermissions.includes(permission)
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this action."
                });
            }

            // 7. Permission granted
            next();

        } catch (error) {
            console.error("Authorization Error:", error);

            return res.status(500).json({
                success: false,
                message: "Authorization failed."
            });
        }
    };
};

module.exports = authorize;
