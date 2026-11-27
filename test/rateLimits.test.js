const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const {
    loginRateLimit,
    registrationRateLimit,
} = require("../dist/middleware/rateLimits");

const requestStatuses = async (limiter, requestCount) => {
    const app = express();
    app.set("trust proxy", false);
    app.post("/auth", limiter, (req, res) => res.sendStatus(200));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));

    try {
        const statuses = [];
        const address = server.address();
        for (let index = 0; index < requestCount; index += 1) {
            const response = await fetch(`http://127.0.0.1:${address.port}/auth`, {
                method: "POST",
                headers: { connection: "close" },
            });
            statuses.push(response.status);
        }
        return statuses;
    } finally {
        if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
        }
        await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
        });
    }
};

test("login limiter rejects attempts after the configured threshold", async () => {
    const statuses = await requestStatuses(loginRateLimit, 11);
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(200));
    assert.equal(statuses[10], 429);
});

test("registration limiter rejects attempts after the configured threshold", async () => {
    const statuses = await requestStatuses(registrationRateLimit, 6);
    assert.deepEqual(statuses.slice(0, 5), Array(5).fill(200));
    assert.equal(statuses[5], 429);
});
