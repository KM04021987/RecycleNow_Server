import bcrypt from "bcryptjs";
const database = require("./database");

const createNewUser = async (data) => {
    const passwordHash = await bcrypt.hash(data.password, 10);
    await database.query(
        "INSERT INTO " +
            database.schema +
            ".USER_DETAIL (FULLNAME, PHONE_NO, PASSWORD, USER_TYPE) values(?, ?, ?, ?);",
        [data.fullname, data.phone, passwordHash, data.usertype]
    );
};

const checkExistPhone = async (phone) => {
    const rows = await database.query(
        "SELECT 1 FROM " +
            database.schema +
            ".USER_DETAIL WHERE PHONE_NO = ? FETCH FIRST 1 ROWS ONLY WITH UR;",
        [phone]
    );
    return rows.length > 0;
};

const findUserByPhone = async (phone) => {
    const rows = await database.query(
        "SELECT * FROM " +
            database.schema +
            ".USER_DETAIL WHERE PHONE_NO = ? FETCH FIRST 1 ROWS ONLY WITH UR;",
        [phone]
    );
    return rows[0] || null;
};

const comparePassword = async (password, user) => {
    if (!user || typeof user.PASSWORD !== "string") {
        return false;
    }

    return bcrypt.compare(password, user.PASSWORD);
};

module.exports = {
    createNewUser,
    checkExistPhone,
    findUserByPhone,
    comparePassword,
};
