const database = require("./database");
const pickupTable = `${database.schema}.PICKUP_REQUEST`;
const contactRequestTable = `${database.schema}.PICKUP_CONTACT_REQUEST`;
const userTable = `${database.schema}.USER_DETAIL`;

const newPickupService = async (pickupinfo) => {
    await database.query(
        `INSERT INTO ${pickupTable} (DONOR_ACCOUNT, PLASTIC_BOTTLE, PLASTIC_WRAPPER, GLASS_BOTTLE, METAL_CANS, PAPER_WASTE, OTHER_WASTE, DONOR_COUNTRY, DONOR_STATE, DONOR_CITY, DONOR_PIN_OR_ZIP, DONOR_ADDRESS, DONOR_PHONE_NO) values(?,?,?,?,?,?,?,?,?,?,?,?,?);`,
        [
            pickupinfo.account,
            pickupinfo.plasticbottles,
            pickupinfo.plasticwrapper,
            pickupinfo.glassbottles,
            pickupinfo.metalcans,
            pickupinfo.paperbox,
            pickupinfo.otherthermocolplasticwaste,
            pickupinfo.country,
            pickupinfo.state,
            pickupinfo.city,
            pickupinfo.ziporpin,
            pickupinfo.address,
            pickupinfo.phone,
        ]
    );
};

const updatePickupService = async (pickupinfo) =>
    database.transaction(async (connection) => {
        const existingRows = await connection.query(
            `SELECT PICKUP_STATUS FROM ${pickupTable} WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ? FOR UPDATE OF PICKUP_STATUS;`,
            [pickupinfo.pickuprequestno, pickupinfo.account]
        );
        if (existingRows.length === 0) {
            return "not-found";
        }
        if (existingRows[0].PICKUP_STATUS !== "OPEN") {
            return "not-open";
        }

        await connection.query(
            `UPDATE ${pickupTable} SET PLASTIC_BOTTLE = ?, PLASTIC_WRAPPER = ?, GLASS_BOTTLE = ?, METAL_CANS = ?, PAPER_WASTE = ?, OTHER_WASTE = ?, DONOR_COUNTRY = ?, DONOR_STATE = ?, DONOR_CITY = ?, DONOR_PIN_OR_ZIP = ?, DONOR_ADDRESS = ?, DONOR_PHONE_NO = ? WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ? AND PICKUP_STATUS = 'OPEN';`,
            [
                pickupinfo.plasticbottles,
                pickupinfo.plasticwrapper,
                pickupinfo.glassbottles,
                pickupinfo.metalcans,
                pickupinfo.paperbox,
                pickupinfo.otherthermocolplasticwaste,
                pickupinfo.country,
                pickupinfo.state,
                pickupinfo.city,
                pickupinfo.ziporpin,
                pickupinfo.address,
                pickupinfo.phone,
                pickupinfo.pickuprequestno,
                pickupinfo.account,
            ]
        );
        return "updated";
    });

const fetchPickupRequests = async (account) =>
    database.query(
        `SELECT * FROM ${pickupTable} WHERE DONOR_ACCOUNT = ? ORDER BY LAST_UPDATED_TS DESC FETCH FIRST 5 ROWS ONLY WITH UR;`,
        [account]
    );

const fetchPickupRequestsByLocation = async (
    country,
    state,
    city,
    receiverAccount
) =>
    database.query(
        `SELECT P.PICKUP_REQUEST_NO, P.ADD_TS, P.PLASTIC_BOTTLE, P.PLASTIC_WRAPPER, P.GLASS_BOTTLE, P.METAL_CANS, P.PAPER_WASTE, P.OTHER_WASTE, P.DONOR_COUNTRY, P.DONOR_STATE, P.DONOR_CITY, P.PICKUP_STATUS, C.REQUEST_STATUS AS CONTACT_REQUEST_STATUS, CASE WHEN C.REQUEST_STATUS = 'ACCEPTED' AND P.PICKUP_STATUS IN ('CLAIMED', 'COMPLETED') THEN P.DONOR_PIN_OR_ZIP END AS DONOR_PIN_OR_ZIP, CASE WHEN C.REQUEST_STATUS = 'ACCEPTED' AND P.PICKUP_STATUS IN ('CLAIMED', 'COMPLETED') THEN P.DONOR_ADDRESS END AS DONOR_ADDRESS, CASE WHEN C.REQUEST_STATUS = 'ACCEPTED' AND P.PICKUP_STATUS IN ('CLAIMED', 'COMPLETED') THEN P.DONOR_PHONE_NO END AS DONOR_PHONE_NO FROM ${pickupTable} P LEFT JOIN ${contactRequestTable} C ON C.PICKUP_REQUEST_NO = P.PICKUP_REQUEST_NO AND C.RECEIVER_ACCOUNT = ? WHERE UPPER(P.DONOR_COUNTRY) = UPPER(?) AND UPPER(P.DONOR_STATE) = UPPER(?) AND UPPER(P.DONOR_CITY) = UPPER(?) AND (P.PICKUP_STATUS = 'OPEN' OR C.REQUEST_STATUS IN ('ACCEPTED', 'DECLINED')) ORDER BY P.LAST_UPDATED_TS DESC FETCH FIRST 50 ROWS ONLY WITH UR;`,
        [receiverAccount, country, state, city]
    );

const createContactRequest = async (pickupRequestNo, receiverAccount) =>
    database.transaction(async (connection) => {
        const pickupRows = await connection.query(
            `SELECT DONOR_ACCOUNT, PICKUP_STATUS FROM ${pickupTable} WHERE PICKUP_REQUEST_NO = ? FOR UPDATE OF PICKUP_STATUS;`,
            [pickupRequestNo]
        );
        if (pickupRows.length === 0) {
            return "not-found";
        }
        if (String(pickupRows[0].DONOR_ACCOUNT) === String(receiverAccount)) {
            return "own-request";
        }
        if (pickupRows[0].PICKUP_STATUS !== "OPEN") {
            return "not-open";
        }

        const existingRows = await connection.query(
            `SELECT REQUEST_STATUS FROM ${contactRequestTable} WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ?;`,
            [pickupRequestNo, receiverAccount]
        );
        if (existingRows.length > 0) {
            return "already-requested";
        }

        await connection.query(
            `INSERT INTO ${contactRequestTable} (PICKUP_REQUEST_NO, RECEIVER_ACCOUNT) VALUES (?, ?);`,
            [pickupRequestNo, receiverAccount]
        );
        return "created";
    });

const fetchContactRequestsForDonor = async (pickupRequestNo, donorAccount) =>
    database.query(
        `SELECT C.RECEIVER_ACCOUNT, C.REQUEST_STATUS, C.CREATED_TS, U.FULLNAME, U.PHONE_NO FROM ${contactRequestTable} C INNER JOIN ${pickupTable} P ON P.PICKUP_REQUEST_NO = C.PICKUP_REQUEST_NO INNER JOIN ${userTable} U ON U.ACCOUNT = C.RECEIVER_ACCOUNT WHERE C.PICKUP_REQUEST_NO = ? AND P.DONOR_ACCOUNT = ? AND ((P.PICKUP_STATUS = 'OPEN' AND C.REQUEST_STATUS = 'PENDING') OR (P.PICKUP_STATUS IN ('CLAIMED', 'COMPLETED') AND C.REQUEST_STATUS = 'ACCEPTED')) ORDER BY C.CREATED_TS FETCH FIRST 50 ROWS ONLY WITH UR;`,
        [pickupRequestNo, donorAccount]
    );

const decideContactRequest = async (
    pickupRequestNo,
    donorAccount,
    receiverAccount,
    decision
) =>
    database.transaction(async (connection) => {
        const pickupRows = await connection.query(
            `SELECT PICKUP_STATUS FROM ${pickupTable} WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ? FOR UPDATE OF PICKUP_STATUS;`,
            [pickupRequestNo, donorAccount]
        );
        if (pickupRows.length === 0) {
            return "not-found";
        }
        if (pickupRows[0].PICKUP_STATUS !== "OPEN") {
            return "not-open";
        }

        const requestRows = await connection.query(
            `SELECT REQUEST_STATUS FROM ${contactRequestTable} WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ? AND REQUEST_STATUS = 'PENDING' FOR UPDATE OF REQUEST_STATUS;`,
            [pickupRequestNo, receiverAccount]
        );
        if (requestRows.length === 0) {
            return "not-pending";
        }

        if (decision === "ACCEPT") {
            await connection.query(
                `UPDATE ${pickupTable} SET PICKUP_STATUS = 'CLAIMED' WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ? AND PICKUP_STATUS = 'OPEN';`,
                [pickupRequestNo, donorAccount]
            );
            await connection.query(
                `UPDATE ${contactRequestTable} SET REQUEST_STATUS = 'ACCEPTED', UPDATED_TS = CURRENT TIMESTAMP WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ? AND REQUEST_STATUS = 'PENDING';`,
                [pickupRequestNo, receiverAccount]
            );
            await connection.query(
                `UPDATE ${contactRequestTable} SET REQUEST_STATUS = 'DECLINED', UPDATED_TS = CURRENT TIMESTAMP WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT <> ? AND REQUEST_STATUS = 'PENDING';`,
                [pickupRequestNo, receiverAccount]
            );
            return "accepted";
        }

        await connection.query(
            `UPDATE ${contactRequestTable} SET REQUEST_STATUS = 'DECLINED', UPDATED_TS = CURRENT TIMESTAMP WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ? AND REQUEST_STATUS = 'PENDING';`,
            [pickupRequestNo, receiverAccount]
        );
        return "declined";
    });

const cancelPickup = async (pickupRequestNo, donorAccount) =>
    database.transaction(async (connection) => {
        const pickupRows = await connection.query(
            `SELECT PICKUP_STATUS FROM ${pickupTable} WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ? FOR UPDATE OF PICKUP_STATUS;`,
            [pickupRequestNo, donorAccount]
        );
        if (pickupRows.length === 0) {
            return "not-found";
        }
        if (!["OPEN", "CLAIMED"].includes(pickupRows[0].PICKUP_STATUS)) {
            return "not-cancellable";
        }

        await connection.query(
            `UPDATE ${pickupTable} SET PICKUP_STATUS = 'CANCELLED' WHERE PICKUP_REQUEST_NO = ? AND DONOR_ACCOUNT = ?;`,
            [pickupRequestNo, donorAccount]
        );
        await connection.query(
            `UPDATE ${contactRequestTable} SET REQUEST_STATUS = 'DECLINED', UPDATED_TS = CURRENT TIMESTAMP WHERE PICKUP_REQUEST_NO = ? AND REQUEST_STATUS = 'PENDING';`,
            [pickupRequestNo]
        );
        return "cancelled";
    });

const completePickup = async (pickupRequestNo, receiverAccount) =>
    database.transaction(async (connection) => {
        const pickupRows = await connection.query(
            `SELECT PICKUP_STATUS FROM ${pickupTable} WHERE PICKUP_REQUEST_NO = ? AND PICKUP_STATUS = 'CLAIMED' FOR UPDATE OF PICKUP_STATUS;`,
            [pickupRequestNo]
        );
        if (pickupRows.length === 0) {
            return false;
        }

        const requestRows = await connection.query(
            `SELECT REQUEST_STATUS FROM ${contactRequestTable} WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ? AND REQUEST_STATUS = 'ACCEPTED';`,
            [pickupRequestNo, receiverAccount]
        );
        if (requestRows.length === 0) {
            return false;
        }

        await connection.query(
            `UPDATE ${pickupTable} SET PICKUP_STATUS = 'COMPLETED' WHERE PICKUP_REQUEST_NO = ? AND PICKUP_STATUS = 'CLAIMED' AND EXISTS (SELECT 1 FROM ${contactRequestTable} WHERE PICKUP_REQUEST_NO = ? AND RECEIVER_ACCOUNT = ? AND REQUEST_STATUS = 'ACCEPTED');`,
            [pickupRequestNo, pickupRequestNo, receiverAccount]
        );
        return true;
    });

module.exports = {
    newPickupService,
    updatePickupService,
    fetchPickupRequests,
    fetchPickupRequestsByLocation,
    createContactRequest,
    fetchContactRequestsForDonor,
    decideContactRequest,
    cancelPickup,
    completePickup,
};
