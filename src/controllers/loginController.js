import loginService from "../services/loginService";
import profileService from "../services/profileService";
const jwt = require("jsonwebtoken");
const jwtSecret = require("../config/jwtSecret");

const validPhone = (phone) =>
    typeof phone === "string" && /^\d{10}$/.test(phone);

const createNewUser = async (req, res) => {
    const body = req.body || {};
    const fullname =
        typeof body.fullname === "string" ? body.fullname.trim() : "";
    const phone = body.phone;
    const password = body.password;
    const confirmpassword = body.confirmpassword;
    const usertype =
        typeof body.usertype === "string"
            ? body.usertype.toUpperCase()
            : "";

    if (
        fullname.length < 2 ||
        fullname.length > 30 ||
        !validPhone(phone) ||
        typeof password !== "string" ||
        Buffer.byteLength(password, "utf8") < 8 ||
        Buffer.byteLength(password, "utf8") > 72 ||
        password !== confirmpassword ||
        !["D", "R"].includes(usertype)
    ) {
        return res
            .status(400)
            .json({ message: "Registration details are invalid." });
    }

    if (await loginService.checkExistPhone(phone)) {
        return res
            .status(409)
            .json({ message: "This phone number is already registered." });
    }

    try {
        await loginService.createNewUser({ fullname, phone, password, usertype });
    } catch (error) {
        if (error.sqlcode === -803 || error.sqlstate === "23505") {
            return res
                .status(409)
                .json({ message: "This phone number is already registered." });
        }
        throw error;
    }
    return res.status(201).json({ message: "Successfully registered." });
};

const getPageLogin = async (req, res) => {
    const { phone, password } = req.body || {};
    if (
        !validPhone(phone) ||
        typeof password !== "string" ||
        password.length === 0 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        return res
            .status(400)
            .json({ message: "Phone number and password are required." });
    }

    const user = await loginService.findUserByPhone(phone);
    if (!user || !(await loginService.comparePassword(password, user))) {
        return res
            .status(401)
            .json({ message: "Invalid phone number or password." });
    }

    const usertype = String(user.USER_TYPE).toUpperCase();
    if (
        !["D", "R"].includes(usertype) ||
        user.ACCOUNT === null ||
        user.ACCOUNT === undefined
    ) {
        return res
            .status(403)
            .json({ message: "This account cannot sign in." });
    }

    const token = jwt.sign({ account: user.ACCOUNT, usertype }, jwtSecret, {
        expiresIn: "1h",
    });
    const pickupdata =
        usertype === "D"
            ? await profileService.fetchPickupRequests(user.ACCOUNT)
            : [];
    const publicUser = Object.fromEntries(
        Object.entries(user).filter(([key]) => key.toUpperCase() !== "PASSWORD")
    );

    return res.json({
        user: publicUser,
        token,
        usertype,
        pickupdata,
    });
};

module.exports = {
    getPageLogin,
    createNewUser,
};
