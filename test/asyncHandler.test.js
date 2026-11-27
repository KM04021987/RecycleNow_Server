const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
process.env.DB_SCHEMA = "TEST_SCHEMA";
const asyncHandler = require("../dist/middleware/asyncHandler");
const initWebRoutes = require("../dist/routes/web");
const loginService = require("../dist/services/loginService");

test("async route errors are forwarded to Express error middleware", async () => {
    const expectedError = new Error("database unavailable");
    let forwardedError;
    const handler = asyncHandler(async () => {
        throw expectedError;
    });

    handler({}, {}, (error) => {
        forwardedError = error;
    });
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(forwardedError, expectedError);
});

test("a failed database-backed route returns 500 without stopping the server", async () => {
    const originalFindUserByPhone = loginService.findUserByPhone;
    loginService.findUserByPhone = async () => {
        throw Object.assign(new Error("database unavailable"), {
            sqlstate: "08001",
        });
    };

    const app = express();
    app.set("trust proxy", false);
    app.use(express.json());
    initWebRoutes(app);
    app.use((error, req, res, next) => {
        res.status(500).json({ message: "Internal server error." });
    });
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));

    try {
        const address = server.address();
        const loginResponse = await fetch(
            `http://127.0.0.1:${address.port}/login`,
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    connection: "close",
                },
                body: JSON.stringify({ phone: "5551234567", password: "pass" }),
            }
        );
        assert.equal(loginResponse.status, 500);

        const rootResponse = await fetch(`http://127.0.0.1:${address.port}/`, {
            headers: { connection: "close" },
        });
        assert.equal(rootResponse.status, 200);
    } finally {
        loginService.findUserByPhone = originalFindUserByPhone;
        if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
        }
        await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
        });
    }
});
