const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const createCorsMiddleware = require("../dist/middleware/cors");

test("CORS allows configured web origins and rejects other browser origins", async () => {
    const app = express();
    app.use(createCorsMiddleware("http://localhost:3000"));
    app.get("/resource", (req, res) => res.json({ ok: true }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));

    try {
        const address = server.address();
        const allowedResponse = await fetch(
            `http://127.0.0.1:${address.port}/resource`,
            {
                method: "OPTIONS",
                headers: {
                    Origin: "http://localhost:3000",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "authorization,content-type",
                    connection: "close",
                },
            }
        );
        assert.equal(allowedResponse.status, 204);
        assert.equal(
            allowedResponse.headers.get("access-control-allow-origin"),
            "http://localhost:3000"
        );
        assert.match(
            allowedResponse.headers.get("access-control-allow-headers"),
            /Authorization/
        );

        const rejectedResponse = await fetch(
            `http://127.0.0.1:${address.port}/resource`,
            {
                headers: {
                    Origin: "https://untrusted.example",
                    connection: "close",
                },
            }
        );
        assert.equal(rejectedResponse.status, 403);
    } finally {
        if (typeof server.closeAllConnections === "function") {
            server.closeAllConnections();
        }
        await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
        });
    }
});
