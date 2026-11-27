require("dotenv").config({ quiet: true });
const ibmdb = require("ibm_db");

const schema = process.env.DB_SCHEMA;
if (!schema || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema)) {
    throw new Error("DB_SCHEMA must be a valid unquoted Db2 schema name.");
}

const connectionString = [
    "DATABASE=" + process.env.DB_DATABASE,
    "HOSTNAME=" + process.env.DB_HOSTNAME,
    "PORT=" + process.env.DB_PORT,
    "UID=" + process.env.DB_UID,
    "PWD=" + process.env.DB_PWD,
    "PROTOCOL=TCPIP",
    "SECURITY=SSL",
].join(";");

const createDatabase = (client, connStr) => ({
    async query(sql, params = []) {
        const connection = await client.open(connStr);
        try {
            return await connection.query(sql, params);
        } finally {
            await connection.close();
        }
    },
    async transaction(operation) {
        let connection;
        let transactionStarted = false;
        let operationError;
        try {
            connection = await client.open(connStr);
            await connection.beginTransaction();
            transactionStarted = true;
            const result = await operation(connection);
            await connection.commitTransaction();
            transactionStarted = false;
            return result;
        } catch (error) {
            operationError = error;
            if (connection && transactionStarted) {
                try {
                    await connection.rollbackTransaction();
                } catch (rollbackError) {
                    console.error(
                        "Unable to roll back the Db2 transaction:",
                        rollbackError
                    );
                }
            }
            throw error;
        } finally {
            if (connection) {
                try {
                    await connection.close();
                } catch (closeError) {
                    if (!operationError) {
                        throw closeError;
                    }
                    console.error(
                        "Unable to close the Db2 connection after an error:",
                        closeError
                    );
                }
            }
        }
    },
});

module.exports = {
    ...createDatabase(ibmdb, connectionString),
    createDatabase,
    schema,
};
