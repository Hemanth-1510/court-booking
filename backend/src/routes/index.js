const express = require("express");
const publicRouter = require("./public");
const adminRouter = require("./admin");

const router = express.Router();

router.use("/", publicRouter);
router.use("/admin", adminRouter);

module.exports = router;

