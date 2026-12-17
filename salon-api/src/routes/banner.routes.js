// salon-api/src/routes/banner.routes.js
const express = require('express');
const router = express.Router();
const bannerController = require('../controllers/banner.controller');
const { bannerActionLimiter } = require('../middleware/rateLimiter.middleware');

// Public routes for Customer App
router.get('/', bannerController.getActiveBanners);
router.get('/salon/:salonId', bannerController.getSalonOffers);
router.post('/validate', bannerActionLimiter, bannerController.validateOffer);
router.post('/:id/click', bannerActionLimiter, bannerController.trackBannerClick);

module.exports = router;
