const jwt = require("jsonwebtoken");
const jwtSecret = require("../config/jwtSecret");

const authenticate = (req, res, next) => {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        return res.status(401).json({ message: "Authentication required." });
    }

    try {
        const claims = jwt.verify(match[1], jwtSecret);
        if (
            !claims ||
            typeof claims !== "object" ||
            (typeof claims.account !== "string" &&
                typeof claims.account !== "number") ||
            String(claims.account).length === 0 ||
            !["D", "R"].includes(claims.usertype)
        ) {
            return res
                .status(401)
                .json({ message: "Invalid authentication token." });
        }

        req.auth = {
            account: claims.account,
            usertype: claims.usertype,
        };
        return next();
    } catch (error) {
        return res
            .status(401)
            .json({ message: "Invalid or expired authentication token." });
    }
};

const requireDonor = (req, res, next) => {
    if (req.auth.usertype !== "D") {
        return res.status(403).json({ message: "Donor access is required." });
    }
    return next();
};

const requireReceiver = (req, res, next) => {
    if (req.auth.usertype !== "R") {
        return res.status(403).json({ message: "Receiver access is required." });
    }
    return next();
};

module.exports = {
    authenticate,
    requireDonor,
    requireReceiver,
};
