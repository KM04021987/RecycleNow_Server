const API_BASE_URL = "https://api.countrystatecity.in/v1";
const LOCATION_CACHE_TTL_MS = 60 * 60 * 1000;
const LOCATION_CACHE_MAX_ENTRIES = 256;
const locationCache = new Map();

const proxyLocationRequest = async (url, res) => {
    const apiKey = process.env.CSC_API_KEY;
    if (!apiKey) {
        return res
            .status(503)
            .json({ message: "Location service is not configured." });
    }

    const cached = locationCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
        locationCache.delete(url);
        locationCache.set(url, cached);
        return res.json(cached.data);
    }
    if (cached) {
        locationCache.delete(url);
    }

    let response;
    try {
        response = await fetch(url, {
            headers: { "X-CSCAPI-KEY": apiKey },
            signal: AbortSignal.timeout(10000),
        });
    } catch (error) {
        console.error("Location provider request failed:", error.message);
        return res
            .status(502)
            .json({ message: "Location provider is unavailable." });
    }

    if (!response.ok) {
        return res
            .status(502)
            .json({ message: "Location provider returned an error." });
    }

    const data = await response.json();
    locationCache.set(url, {
        data,
        expiresAt: Date.now() + LOCATION_CACHE_TTL_MS,
    });
    if (locationCache.size > LOCATION_CACHE_MAX_ENTRIES) {
        locationCache.delete(locationCache.keys().next().value);
    }

    return res.json(data);
};

const getCountries = (req, res) =>
    proxyLocationRequest(`${API_BASE_URL}/countries`, res);

const getStates = (req, res) => {
    const countryCode = req.params.countryCode;
    if (!/^[A-Za-z]{2}$/.test(countryCode)) {
        return res.status(400).json({ message: "Invalid country code." });
    }

    return proxyLocationRequest(
        `${API_BASE_URL}/countries/${encodeURIComponent(countryCode)}/states`,
        res
    );
};

const getCities = (req, res) => {
    const { countryCode, stateCode } = req.params;
    if (
        !/^[A-Za-z]{2}$/.test(countryCode) ||
        !/^[A-Za-z0-9_-]{1,10}$/.test(stateCode)
    ) {
        return res.status(400).json({ message: "Invalid country or state code." });
    }

    return proxyLocationRequest(
        `${API_BASE_URL}/countries/${encodeURIComponent(countryCode)}/states/${encodeURIComponent(stateCode)}/cities`,
        res
    );
};

module.exports = {
    getCountries,
    getStates,
    getCities,
};
