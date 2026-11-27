const createCorsMiddleware = (
    configuredOrigins = process.env.CORS_ORIGINS || "http://localhost:3000"
) => {
    const allowedOrigins = new Set(
        configuredOrigins
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean)
    );

    return (req, res, next) => {
        const origin = req.get("Origin");
        if (!origin) {
            return next();
        }
        if (!allowedOrigins.has(origin)) {
            return res.status(403).json({ message: "This origin is not allowed." });
        }

        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        if (req.method === "OPTIONS") {
            return res.sendStatus(204);
        }
        return next();
    };
};

module.exports = createCorsMiddleware;
