const test = require("node:test");
const assert = require("node:assert/strict");

process.env.DB_SCHEMA = "TEST_SCHEMA";
const { createDatabase } = require("../dist/services/database");

test("database query closes its connection after success", async () => {
    let closed = false;
    const client = {
        async open() {
            return {
                async query(sql, params) {
                    assert.equal(sql, "SELECT 1");
                    assert.deepEqual(params, []);
                    return [{ value: 1 }];
                },
                async close() {
                    closed = true;
                },
            };
        },
    };
    const database = createDatabase(client, "test-connection");

    assert.deepEqual(await database.query("SELECT 1"), [{ value: 1 }]);
    assert.equal(closed, true);
});

test("database query closes its connection when the query fails", async () => {
    let closed = false;
    const queryError = new Error("query failed");
    const client = {
        async open() {
            return {
                async query() {
                    throw queryError;
                },
                async close() {
                    closed = true;
                },
            };
        },
    };
    const database = createDatabase(client, "test-connection");

    await assert.rejects(database.query("SELECT 1"), queryError);
    assert.equal(closed, true);
});

test("database transaction commits and closes its connection", async () => {
    const calls = [];
    const connection = {
        async beginTransaction() {
            calls.push("begin");
        },
        async query() {
            calls.push("query");
            return [];
        },
        async commitTransaction() {
            calls.push("commit");
        },
        async rollbackTransaction() {
            calls.push("rollback");
        },
        async close() {
            calls.push("close");
        },
    };
    const database = createDatabase(
        { async open() { return connection; } },
        "test-connection"
    );

    await database.transaction(async (transaction) => {
        await transaction.query("UPDATE TEST_TABLE");
    });

    assert.deepEqual(calls, ["begin", "query", "commit", "close"]);
});

test("database transaction rolls back when its operation fails", async () => {
    const calls = [];
    const operationError = new Error("transaction failed");
    const connection = {
        async beginTransaction() {
            calls.push("begin");
        },
        async commitTransaction() {
            calls.push("commit");
        },
        async rollbackTransaction() {
            calls.push("rollback");
        },
        async close() {
            calls.push("close");
        },
    };
    const database = createDatabase(
        { async open() { return connection; } },
        "test-connection"
    );

    await assert.rejects(
        database.transaction(async () => {
            throw operationError;
        }),
        operationError
    );
    assert.deepEqual(calls, ["begin", "rollback", "close"]);
});
