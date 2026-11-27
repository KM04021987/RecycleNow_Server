import express from "express";
import locationController from "../controllers/locationController";
import loginController from "../controllers/loginController";
import profileController from "../controllers/profileController";
const asyncHandler = require("../middleware/asyncHandler");
const { loginRateLimit, registrationRateLimit } = require("../middleware/rateLimits");
const {
    authenticate,
    requireDonor,
    requireReceiver,
} = require("../middleware/auth");

const router = express.Router();

const initWebRoutes = (app) => {
    router.get("/", (req, res) => {
        res.json({ message: "Hello from server!" });
    });

    /*Register, Login Authentication & Logout - Starts*/
    router.post(
        "/register",
        registrationRateLimit,
        asyncHandler(loginController.createNewUser)
    );
    router.post("/login", loginRateLimit, asyncHandler(loginController.getPageLogin));
    router.get(
        "/locations/countries",
        authenticate,
        asyncHandler(locationController.getCountries)
    );
    router.get(
        "/locations/countries/:countryCode/states",
        authenticate,
        asyncHandler(locationController.getStates)
    );
    router.get(
        "/locations/countries/:countryCode/states/:stateCode/cities",
        authenticate,
        asyncHandler(locationController.getCities)
    );
    router.get(
        "/receiver/pickups",
        authenticate,
        requireReceiver,
        asyncHandler(profileController.getReceiverPickupRequests)
    );
    router.get(
        "/donor/pickups",
        authenticate,
        requireDonor,
        asyncHandler(profileController.getDonorPickupRequests)
    );
    router.post(
        "/receiver/pickups/:pickupRequestNo/contact-requests",
        authenticate,
        requireReceiver,
        asyncHandler(profileController.requestPickupContact)
    );
    router.post(
        "/receiver/pickups/:pickupRequestNo/complete",
        authenticate,
        requireReceiver,
        asyncHandler(profileController.completePickup)
    );
    router.get(
        "/donor/pickups/:pickupRequestNo/contact-requests",
        authenticate,
        requireDonor,
        asyncHandler(profileController.getPickupContactRequests)
    );
    router.post(
        "/donor/pickups/:pickupRequestNo/contact-requests/:receiverAccount",
        authenticate,
        requireDonor,
        asyncHandler(profileController.decidePickupContactRequest)
    );
    router.post(
        "/donor/pickups/:pickupRequestNo/cancel",
        authenticate,
        requireDonor,
        asyncHandler(profileController.cancelPickup)
    );

    /* Create a new pickup */
    router.post(
        "/newpickup",
        authenticate,
        requireDonor,
        asyncHandler(profileController.newPickup)
    );
    router.post(
        "/updatepickup",
        authenticate,
        requireDonor,
        asyncHandler(profileController.updatePickup)
    );

    /*Register, Login Authentication & Logout - Ends*/

    return app.use("/", router);
};

module.exports = initWebRoutes;
