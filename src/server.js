require("dotenv").config({ quiet: true });
import express from "express";
import initWebRoutes from "./routes/web";
const createCorsMiddleware = require("./middleware/cors");

const app = express();
const trustProxyHops =
    process.env.TRUST_PROXY_HOPS === undefined
        ? 1
        : Number(process.env.TRUST_PROXY_HOPS);
if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new Error("TRUST_PROXY_HOPS must be a non-negative integer.");
}
app.set("trust proxy", trustProxyHops);
app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));

app.use(createCorsMiddleware());

initWebRoutes(app);

app.use((err, req, res, next) => {
    console.error("Request failed:", {
        name: err.name,
        code: err.code,
        sqlcode: err.sqlcode,
        sqlstate: err.sqlstate,
    });
    if (res.headersSent) {
        return next(err);
    }
    return res.status(500).json({ message: "Internal server error." });
});

const port = process.env.PORT || 8080;
app.listen(port, () =>
    console.log(`RecycleNow_Server is running on port ${port}!`)
);
