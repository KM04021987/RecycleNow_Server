require("dotenv").config({ quiet: true });
const { randomBytes } = require("crypto");

const configuredSecret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === "production" && !configuredSecret) {
    throw new Error("JWT_SECRET must be configured in production.");
}
if (configuredSecret && Buffer.byteLength(configuredSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes.");
}

module.exports = configuredSecret || randomBytes(64).toString("hex");
