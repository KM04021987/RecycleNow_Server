# RecycleNow Server

## Requirements

- Node.js `^22.18.0` or `>=24.11.0` (Node.js 26.13.1 was used for validation)
- npm
- Access to the IBM Db2 database and its required client driver

## Setup

1. Install dependencies with `npm ci`.
2. Create a local `.env` file with `PORT`, `DB_DATABASE`, `DB_HOSTNAME`,
   `DB_PORT`, `DB_UID`, `DB_PWD`, `DB_SCHEMA`, a newly generated
   `CSC_API_KEY`, and a strong `JWT_SECRET` of at least 32 bytes.
   `TRUST_PROXY_HOPS` defaults to `1` for the current reverse-proxy deployment;
   set it to match the trusted proxy chain, or `0` when the server is directly
   exposed. `CORS_ORIGINS` is a comma-separated allowlist of browser origins;
   it defaults to `http://localhost:3000` for local web development. Set it to
   the deployed web app's exact origin(s) before using the web client in
   production.
3. Start the server with `npm start`.

The root endpoint (`GET /`) returns a basic server response. Database-backed
routes require a reachable Db2 instance. In development, an ephemeral JWT
secret is generated when `JWT_SECRET` is omitted, so users must sign in again
after a server restart.

## Build

Run `npm run build` to transpile the server into `dist/`. Run the compiled
server with `node dist/server.js`.

## Database migration

Review `migrations/001_pickup_contact_workflow.sql`. Its baseline DDL is the
schema already created in Db2 under `MQY63386`; do not rerun the CREATE TABLE,
CREATE INDEX, or ALTER TABLE statements. Run only the verification queries in
that file to confirm the tables, workflow columns, and indexes exist.

## Authentication

Successful sign-in issues a bearer token that expires after one hour. Pickup
creation and updates require the token and are restricted to the authenticated
donor's account. Registration accepts donor (`D`) or receiver (`R`) roles and
requires matching passwords with 8 to 72 UTF-8 bytes. Authenticated receivers
can search donor requests by country, state, and city; results are limited to
the latest 50 matches. Receiver search exposes only city-level location and
waste information. A receiver must request contact, and the donor must accept
before the receiver can see the donor's address or phone number. Acceptance
claims the pickup; only that receiver can mark it complete, and the donor can
cancel an open or claimed pickup.

Login is limited to 10 attempts per IP per 15 minutes; registration is limited
to 5 attempts per IP per hour. The default in-memory limiter is per server
process and resets on restart.

The client uses authenticated `/locations/...` routes to retrieve country,
state, and city options. Configure `CSC_API_KEY` on the server; do not embed the
provider key in the mobile app.

## Database

The application uses the Db2 tables `USER_DETAIL` and `PICKUP_REQUEST`.
`DB_SCHEMA` must be a valid, unquoted Db2 schema identifier.

Run `npm test` to build the server and run focused authentication, rate-limit,
database-transaction, pickup-workflow, and location-configuration tests.