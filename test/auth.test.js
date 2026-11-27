const test = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET = "test-secret-with-at-least-32-bytes-long";
const jwt = require("jsonwebtoken");
const jwtSecret = require("../dist/config/jwtSecret");
const {
    authenticate,
    requireDonor,
    requireReceiver,
} = require("../dist/middleware/auth");

const createResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
});

test("authentication rejects a missing bearer token", () => {
    const req = { get: () => undefined };
    const res = createResponse();
    let nextCalled = false;

    authenticate(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test("authentication sets identity from a verified bearer token", () => {
    const token = jwt.sign({ account: 42, usertype: "D" }, jwtSecret, {
        expiresIn: "1h",
    });
    const req = { get: () => `Bearer ${token}` };
    const res = createResponse();
    let nextCalled = false;

    authenticate(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.deepEqual(req.auth, { account: 42, usertype: "D" });
});

test("donor-only routes reject receiver tokens", () => {
    const token = jwt.sign({ account: 42, usertype: "R" }, jwtSecret, {
        expiresIn: "1h",
    });
    const req = { get: () => `Bearer ${token}` };
    const authRes = createResponse();
    authenticate(req, authRes, () => {});

    const res = createResponse();
    requireDonor(req, res, () =>
        assert.fail("receiver should not be authorized")
    );

    assert.equal(res.statusCode, 403);
});

test("receiver-only routes reject donor tokens", () => {
    const token = jwt.sign({ account: 42, usertype: "D" }, jwtSecret, {
        expiresIn: "1h",
    });
    const req = { get: () => `Bearer ${token}` };
    const authRes = createResponse();
    authenticate(req, authRes, () => {});

    const res = createResponse();
    requireReceiver(req, res, () =>
        assert.fail("donor should not be authorized")
    );

    assert.equal(res.statusCode, 403);
});
