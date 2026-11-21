# RecycleNow Server

## Requirements

- Node.js `^22.18.0` or `>=24.11.0` (Node.js 26.13.1 was used for validation)
- npm
- Access to the IBM Db2 database and its required client driver

## Setup

1. Install dependencies with `npm ci`.
2. Create a local `.env` file with `PORT`, `DB_DATABASE`, `DB_HOSTNAME`,
   `DB_PORT`, `DB_UID`, `DB_PWD`, and `DB_SCHEMA`.
3. Start the server with `npm start`.

The root endpoint (`GET /`) returns a basic server response. Database-backed
routes require a reachable Db2 instance.

## Build

Run `npm run build` to transpile the server into `dist/`. Run the compiled
server with `node dist/server.js`.

## Database

Below DB2 tables are created:

1. USER_CREDENTIAL