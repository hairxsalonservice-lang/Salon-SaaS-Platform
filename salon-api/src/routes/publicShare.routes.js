const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  renderPublicSalon,
  getAssetLinks,
  getAppleAppSiteAssociation,
} = require("../controllers/publicShare.controller");

const router = express.Router();

const publicShareLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PUBLIC_SHARE_RATE_LIMIT_MAX) || 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many public salon page requests. Please try again later." },
});

router.get("/.well-known/assetlinks.json", getAssetLinks);
router.get("/.well-known/apple-app-site-association", getAppleAppSiteAssociation);
router.get("/salon/:salonId", publicShareLimiter, renderPublicSalon);

module.exports = router;
