import profileService from "../services/profileService";

const getPickupInfo = (body, account) => ({
    account,
    plasticbottles: body.plasticbottles,
    plasticwrapper: body.plasticwrapper,
    glassbottles: body.glassbottles,
    metalcans: body.metalcans,
    paperbox: body.paperbox,
    otherthermocolplasticwaste: body.otherthermocolplasticwaste,
    country: body.country,
    state: body.state,
    city: body.city,
    address: body.address,
    ziporpin: body.ziporpin,
    phone: body.phone,
});

const isValidPickupInfo = (pickupinfo) => {
    const wasteFields = [
        pickupinfo.plasticbottles,
        pickupinfo.plasticwrapper,
        pickupinfo.glassbottles,
        pickupinfo.metalcans,
        pickupinfo.paperbox,
        pickupinfo.otherthermocolplasticwaste,
    ];
    const locationFields = [
        pickupinfo.country,
        pickupinfo.state,
        pickupinfo.city,
        pickupinfo.address,
        pickupinfo.ziporpin,
    ];

    return (
        wasteFields.every(
            (value) =>
                typeof value === "string" &&
                value.trim().length > 0 &&
                value.length <= 100
        ) &&
        locationFields.every(
            (value) =>
                typeof value === "string" &&
                value.trim().length > 0 &&
                value.length <= 100
        ) &&
        typeof pickupinfo.phone === "string" &&
        /^\d{10}$/.test(pickupinfo.phone)
    );
};

const getPickupRequestNo = (value) => {
    const pickupRequestNo = Number(value);
    return Number.isSafeInteger(pickupRequestNo) && pickupRequestNo > 0
        ? pickupRequestNo
        : null;
};

const newPickup = async (req, res) => {
    const pickupinfo = getPickupInfo(req.body || {}, req.auth.account);
    if (!isValidPickupInfo(pickupinfo)) {
        return res.status(400).json({ message: "Pickup details are invalid." });
    }

    await profileService.newPickupService(pickupinfo);
    const pickupdata = await profileService.fetchPickupRequests(
        req.auth.account
    );
    return res.status(201).json({ pickupdata });
};

const updatePickup = async (req, res) => {
    const body = req.body || {};
    const pickuprequestno = Number(body.pickuprequestno);
    if (!Number.isSafeInteger(pickuprequestno) || pickuprequestno <= 0) {
        return res
            .status(400)
            .json({ message: "A valid pickup request number is required." });
    }

    const pickupinfo = {
        ...getPickupInfo(body, req.auth.account),
        pickuprequestno,
    };
    if (!isValidPickupInfo(pickupinfo)) {
        return res.status(400).json({ message: "Pickup details are invalid." });
    }
    const updateStatus = await profileService.updatePickupService(pickupinfo);
    if (updateStatus === "not-found") {
        return res.status(404).json({ message: "Pickup request not found." });
    }
    if (updateStatus === "not-open") {
        return res
            .status(409)
            .json({ message: "Only open pickup requests can be edited." });
    }

    const pickupdata = await profileService.fetchPickupRequests(
        req.auth.account
    );
    return res.json({ pickupdata });
};

const getReceiverPickupRequests = async (req, res) => {
    const location = ["country", "state", "city"].map((field) =>
        typeof req.query[field] === "string" ? req.query[field].trim() : ""
    );
    if (location.some((value) => value.length === 0 || value.length > 100)) {
        return res.status(400).json({
            message: "Country, state, and city are required.",
        });
    }

    const pickupdata = await profileService.fetchPickupRequestsByLocation(
        ...location,
        req.auth.account
    );
    return res.json({ pickupdata });
};

const getDonorPickupRequests = async (req, res) => {
    const pickupdata = await profileService.fetchPickupRequests(
        req.auth.account
    );
    return res.json({ pickupdata });
};

const requestPickupContact = async (req, res) => {
    const pickupRequestNo = getPickupRequestNo(req.params.pickupRequestNo);
    if (!pickupRequestNo) {
        return res
            .status(400)
            .json({ message: "A valid pickup request number is required." });
    }

    const result = await profileService.createContactRequest(
        pickupRequestNo,
        req.auth.account
    );
    if (result === "not-found") {
        return res.status(404).json({ message: "Pickup request not found." });
    }
    if (result === "own-request") {
        return res
            .status(403)
            .json({ message: "You cannot request contact for your own pickup." });
    }
    if (result === "not-open") {
        return res
            .status(409)
            .json({ message: "This pickup request is no longer open." });
    }
    if (result === "already-requested") {
        return res
            .status(409)
            .json({ message: "You have already requested contact for this pickup." });
    }

    return res.status(201).json({ status: "PENDING" });
};

const getPickupContactRequests = async (req, res) => {
    const pickupRequestNo = getPickupRequestNo(req.params.pickupRequestNo);
    if (!pickupRequestNo) {
        return res
            .status(400)
            .json({ message: "A valid pickup request number is required." });
    }

    const requests = await profileService.fetchContactRequestsForDonor(
        pickupRequestNo,
        req.auth.account
    );
    return res.json({ requests });
};

const decidePickupContactRequest = async (req, res) => {
    const pickupRequestNo = getPickupRequestNo(req.params.pickupRequestNo);
    const receiverAccount = getPickupRequestNo(req.params.receiverAccount);
    const decision =
        typeof (req.body || {}).decision === "string"
            ? req.body.decision.toUpperCase()
            : "";
    if (!pickupRequestNo || !receiverAccount || !["ACCEPT", "DECLINE"].includes(decision)) {
        return res.status(400).json({
            message: "A valid pickup, receiver, and decision are required.",
        });
    }

    const result = await profileService.decideContactRequest(
        pickupRequestNo,
        req.auth.account,
        receiverAccount,
        decision
    );
    if (result === "not-found") {
        return res.status(404).json({ message: "Pickup request not found." });
    }
    if (result === "not-open") {
        return res
            .status(409)
            .json({ message: "This pickup request is no longer open." });
    }
    if (result === "not-pending") {
        return res
            .status(404)
            .json({ message: "Pending contact request not found." });
    }

    return res.json({ status: result === "accepted" ? "CLAIMED" : "DECLINED" });
};

const cancelPickup = async (req, res) => {
    const pickupRequestNo = getPickupRequestNo(req.params.pickupRequestNo);
    if (!pickupRequestNo) {
        return res
            .status(400)
            .json({ message: "A valid pickup request number is required." });
    }

    const result = await profileService.cancelPickup(
        pickupRequestNo,
        req.auth.account
    );
    if (result === "not-found") {
        return res.status(404).json({ message: "Pickup request not found." });
    }
    if (result === "not-cancellable") {
        return res
            .status(409)
            .json({ message: "This pickup request can no longer be cancelled." });
    }

    return res.json({ status: "CANCELLED" });
};

const completePickup = async (req, res) => {
    const pickupRequestNo = getPickupRequestNo(req.params.pickupRequestNo);
    if (!pickupRequestNo) {
        return res
            .status(400)
            .json({ message: "A valid pickup request number is required." });
    }

    const completed = await profileService.completePickup(
        pickupRequestNo,
        req.auth.account
    );
    if (!completed) {
        return res.status(409).json({
            message: "Only the receiver who claimed a pickup can complete it.",
        });
    }

    return res.json({ status: "COMPLETED" });
};

module.exports = {
    newPickup,
    updatePickup,
    getReceiverPickupRequests,
    getDonorPickupRequests,
    requestPickupContact,
    getPickupContactRequests,
    decidePickupContactRequest,
    cancelPickup,
    completePickup,
};
