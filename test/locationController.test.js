const test = require("node:test");
const assert = require("node:assert/strict");
const locationController = require("../dist/controllers/locationController");

test("location lookup reports missing provider configuration", async () => {
    const originalApiKey = process.env.CSC_API_KEY;
    delete process.env.CSC_API_KEY;

    const res = {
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
    };

    try {
        await locationController.getCountries({}, res);
        assert.equal(res.statusCode, 503);
        assert.equal(res.body.message, "Location service is not configured.");
    } finally {
        if (originalApiKey === undefined) {
            delete process.env.CSC_API_KEY;
        } else {
            process.env.CSC_API_KEY = originalApiKey;
        }
    }
});

test("location lookups reuse successful provider responses", async () => {
    const originalApiKey = process.env.CSC_API_KEY;
    const originalFetch = global.fetch;
    const locationData = [{ iso2: "US", name: "United States" }];
    let fetchCount = 0;
    process.env.CSC_API_KEY = "test-key";
    global.fetch = async (url, options) => {
        fetchCount += 1;
        assert.equal(url, "https://api.countrystatecity.in/v1/countries");
        assert.equal(options.headers["X-CSCAPI-KEY"], "test-key");
        return {
            ok: true,
            json: async () => locationData,
        };
    };

    const createResponse = () => ({
        body: null,
        json(body) {
            this.body = body;
            return this;
        },
    });

    try {
        const firstResponse = createResponse();
        const secondResponse = createResponse();
        await locationController.getCountries({}, firstResponse);
        await locationController.getCountries({}, secondResponse);

        assert.equal(fetchCount, 1);
        assert.deepEqual(firstResponse.body, locationData);
        assert.deepEqual(secondResponse.body, locationData);
    } finally {
        global.fetch = originalFetch;
        if (originalApiKey === undefined) {
            delete process.env.CSC_API_KEY;
        } else {
            process.env.CSC_API_KEY = originalApiKey;
        }
    }
});
