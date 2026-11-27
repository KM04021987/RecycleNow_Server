const test = require("node:test");
const assert = require("node:assert/strict");

process.env.DB_SCHEMA = "TEST_SCHEMA";
const database = require("../dist/services/database");
const profileService = require("../dist/services/profileService");

const pickupInfo = {
    account: 42,
    plasticbottles: 1,
    plasticwrapper: 2,
    glassbottles: 3,
    metalcans: 4,
    paperbox: 5,
    otherthermocolplasticwaste: 6,
    country: "US",
    state: "CA",
    city: "Example",
    address: "10 Main Street",
    ziporpin: "90210",
    phone: "5551234567",
    pickuprequestno: 7,
};

test("new pickup stores postal code before address", async () => {
    const originalQuery = database.query;
    let queryParams;
    database.query = async (sql, params) => {
        queryParams = params;
        return [];
    };

    try {
        await profileService.newPickupService(pickupInfo);
        assert.equal(queryParams[10], pickupInfo.ziporpin);
        assert.equal(queryParams[11], pickupInfo.address);
    } finally {
        database.query = originalQuery;
    }
});

test("pickup update locks and updates an open request owned by the donor", async () => {
    const originalTransaction = database.transaction;
    const queries = [];
    database.transaction = (operation) =>
        operation({
            async query(sql, params) {
                queries.push({ sql, params });
                return queries.length === 1
                    ? [{ PICKUP_STATUS: "OPEN" }]
                    : [];
            },
        });

    try {
        assert.equal(
            await profileService.updatePickupService(pickupInfo),
            "updated"
        );
        assert.match(
            queries[0].sql,
            /PICKUP_REQUEST_NO = \? AND DONOR_ACCOUNT = \? FOR UPDATE/
        );
        assert.deepEqual(queries[0].params, [
            pickupInfo.pickuprequestno,
            pickupInfo.account,
        ]);
        assert.match(
            queries[1].sql,
            /PICKUP_REQUEST_NO = \? AND DONOR_ACCOUNT = \?/
        );
        assert.deepEqual(queries[1].params.slice(-2), [
            pickupInfo.pickuprequestno,
            pickupInfo.account,
        ]);
    } finally {
        database.transaction = originalTransaction;
    }
});

test("pickup update does not modify a request owned by another donor", async () => {
    const originalTransaction = database.transaction;
    const queries = [];
    database.transaction = (operation) =>
        operation({
            async query(sql) {
                queries.push(sql);
                return [];
            },
        });

    try {
        assert.equal(
            await profileService.updatePickupService(pickupInfo),
            "not-found"
        );
        assert.equal(queries.length, 1);
    } finally {
        database.transaction = originalTransaction;
    }
});

test("receiver pickup search filters by location and caps results", async () => {
    const originalQuery = database.query;
    let query;
    database.query = async (sql, params) => {
        query = { sql, params };
        return [];
    };

    try {
        await profileService.fetchPickupRequestsByLocation(
            "US",
            "CA",
            "Example",
            84
        );
        assert.match(query.sql, /UPPER\(P\.DONOR_COUNTRY\) = UPPER\(\?\)/);
        assert.match(query.sql, /UPPER\(P\.DONOR_STATE\) = UPPER\(\?\)/);
        assert.match(query.sql, /UPPER\(P\.DONOR_CITY\) = UPPER\(\?\)/);
        assert.match(
            query.sql,
            /CASE WHEN C\.REQUEST_STATUS = 'ACCEPTED' AND P\.PICKUP_STATUS IN \('CLAIMED', 'COMPLETED'\) THEN P\.DONOR_ADDRESS END/
        );
        assert.match(
            query.sql,
            /CASE WHEN C\.REQUEST_STATUS = 'ACCEPTED' AND P\.PICKUP_STATUS IN \('CLAIMED', 'COMPLETED'\) THEN P\.DONOR_PHONE_NO END/
        );
        assert.match(query.sql, /P\.PICKUP_STATUS = 'OPEN'/);
        assert.match(query.sql, /FETCH FIRST 50 ROWS ONLY/);
        assert.deepEqual(query.params, [84, "US", "CA", "Example"]);
        assert.doesNotMatch(query.sql, /P\.DONOR_ACCOUNT/);
    } finally {
        database.query = originalQuery;
    }
});

test("receiver contact request is created only for another donor's open pickup", async () => {
    const originalTransaction = database.transaction;
    const queries = [];
    database.transaction = (operation) =>
        operation({
            async query(sql, params) {
                queries.push({ sql, params });
                if (queries.length === 1) {
                    return [{ DONOR_ACCOUNT: 42, PICKUP_STATUS: "OPEN" }];
                }
                return [];
            },
        });

    try {
        assert.equal(
            await profileService.createContactRequest(7, 84),
            "created"
        );
        assert.match(queries[0].sql, /FOR UPDATE OF PICKUP_STATUS/);
        assert.match(queries[2].sql, /INSERT INTO .*PICKUP_CONTACT_REQUEST/);
        assert.deepEqual(queries[2].params, [7, 84]);
    } finally {
        database.transaction = originalTransaction;
    }
});

test("accepting contact claims the pickup and declines competing requests", async () => {
    const originalTransaction = database.transaction;
    const queries = [];
    database.transaction = (operation) =>
        operation({
            async query(sql, params) {
                queries.push({ sql, params });
                return queries.length === 1
                    ? [{ PICKUP_STATUS: "OPEN" }]
                    : queries.length === 2
                      ? [{ REQUEST_STATUS: "PENDING" }]
                      : [];
            },
        });

    try {
        assert.equal(
            await profileService.decideContactRequest(7, 42, 84, "ACCEPT"),
            "accepted"
        );
        assert.match(queries[0].sql, /FOR UPDATE OF PICKUP_STATUS/);
        assert.match(queries[2].sql, /PICKUP_STATUS = 'CLAIMED'/);
        assert.match(queries[3].sql, /REQUEST_STATUS = 'ACCEPTED'/);
        assert.match(queries[4].sql, /REQUEST_STATUS = 'DECLINED'/);
        assert.deepEqual(queries[4].params, [7, 84]);
    } finally {
        database.transaction = originalTransaction;
    }
});

test("only the receiver with accepted contact can complete a claimed pickup", async () => {
    const originalTransaction = database.transaction;
    const queries = [];
    database.transaction = (operation) =>
        operation({
            async query(sql, params) {
                queries.push({ sql, params });
                if (queries.length === 1) {
                    return [{ PICKUP_STATUS: "CLAIMED" }];
                }
                return queries.length === 2
                    ? [{ REQUEST_STATUS: "ACCEPTED" }]
                    : [];
            },
        });

    try {
        assert.equal(await profileService.completePickup(7, 84), true);
        assert.match(queries[1].sql, /REQUEST_STATUS = 'ACCEPTED'/);
        assert.match(queries[2].sql, /PICKUP_STATUS = 'COMPLETED'/);
    } finally {
        database.transaction = originalTransaction;
    }
});
