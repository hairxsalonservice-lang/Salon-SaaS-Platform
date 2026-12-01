// salon-api/src/controllers/banner.controller.js
const mongoose = require('mongoose');
const Banner = require('../models/Banner');
const Salon = require('../models/salon.model');
const Branch = require('../models/branch.model');
const { delCachePattern } = require('../services/cache.service');
const { normalizeCitySlug, getCityAliases } = require('../utils/city');

const clearBannerCache = async () => {
  try {
    await delCachePattern('banners:*');
    await delCachePattern('initial_load:*');
  } catch (err) {}
};

const normalizeCity = normalizeCitySlug;

const getSalonBranchCities = async (salonId) => {
  const branches = await Branch.find({ salonId, isActive: true }).select('address.city citySlug');
  const citySet = new Set();
  let primaryCity = '';
  for (const b of branches) {
    const raw = b.address?.city || b.citySlug || '';
    const norm = normalizeCity(raw);
    if (norm) {
      citySet.add(norm);
      if (!primaryCity) primaryCity = b.address?.city || norm;
    }
  }
  return { cities: [...citySet], primaryCity };
};

const activeDateConditions = (now = new Date()) => [
  { $or: [{ startDate: { $exists: false } }, { startDate: null }, { startDate: { $lte: now } }] },
  { $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: now } }] },
];

/**
 * Get active promotional banners for Customer App
 * GET /api/v1/banners
 */
exports.getActiveBanners = async (req, res, next) => {
  try {
    const { city } = req.query;
    const andConditions = [...activeDateConditions()];

    if (city) {
      const normalized = normalizeCity(city);
      const cityAliases = normalized ? getCityAliases(normalized) : [String(city).trim().toLowerCase()];
      const cityRegexes = cityAliases
        .filter(Boolean)
        .map((c) => new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));

      // Global banners: explicitly marked isGlobal OR platform banners with no city/cities set.
      // Salon-specific offers (salonId != null) are NEVER treated as global.
      const globalCondition = {
        $or: [
          { isGlobal: true },
          {
            $and: [
              { $or: [{ salonId: null }, { salonId: { $exists: false } }] },
              { $or: [{ city: { $exists: false } }, { city: '' }, { city: null }] },
              { $or: [{ cities: { $exists: false } }, { cities: { $size: 0 } }] },
            ],
          },
        ],
      };

      const cityMatchConditions = [
        ...(normalized ? [{ cities: normalized }] : []),
        ...cityRegexes.map((rx) => ({ city: rx })),
      ];

      andConditions.push({
        $or: [globalCondition, ...cityMatchConditions],
      });
    }

    const query = { isActive: true, $and: andConditions };
    const banners = await Banner.find(query).sort({ displayOrder: 1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get active offers for a specific salon (Customer App)
 * GET /api/v1/banners/salon/:salonId
 */
exports.getSalonOffers = async (req, res, next) => {
  try {
    const { salonId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(salonId)) {
      return res.status(400).json({ success: false, message: 'Invalid salonId' });
    }

    const offers = await Banner.find({
      isActive: true,
      $and: [
        ...activeDateConditions(),
        {
          $or: [
            { salonId },
            { salonId: null, discountPercentage: { $gt: 0 } },
            { salonId: { $exists: false }, discountPercentage: { $gt: 0 } },
            { isGlobal: true, discountPercentage: { $gt: 0 } },
          ],
        },
      ],
    }).sort({ salonId: -1, discountPercentage: -1, displayOrder: 1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: offers.length,
      data: offers,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Validate a promo code / offer for a booking (Customer App)
 * POST /api/v1/banners/validate
 */
exports.validateOffer = async (req, res, next) => {
  try {
    const { promoCode, salonId, totalAmount = 0 } = req.body;
    const normalizedCode = typeof promoCode === 'string' ? promoCode.trim().toUpperCase() : '';
    if (!normalizedCode) {
      return res.status(400).json({ success: false, message: 'Promo code is required' });
    }

    const escaped = normalizedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const candidates = await Banner.find({
      isActive: true,
      promoCode: new RegExp(`^${escaped}$`, 'i'),
      $and: activeDateConditions(),
    }).sort({ createdAt: -1 });

    // Prefer an offer belonging to this salon, otherwise allow platform-wide (salonId: null)
    const salonMatch = salonId
      ? candidates.find((b) => b.salonId && String(b.salonId) === String(salonId))
      : null;
    const platformMatch = candidates.find((b) => !b.salonId);
    const offer = salonMatch || platformMatch;

    if (!offer) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or expired promo code for this salon',
      });
    }

    const pct = Math.max(0, Math.min(100, Number(offer.discountPercentage) || 0));
    const baseAmount = Math.max(0, Number(totalAmount) || 0);
    const discountAmount = Math.round((baseAmount * pct) / 100);

    res.status(200).json({
      success: true,
      data: {
        bannerId: offer._id,
        title: offer.title,
        details: offer.details || '',
        promoCode: (offer.promoCode || normalizedCode).trim().toUpperCase(),
        discountPercentage: pct,
        discountAmount,
        salonId: offer.salonId || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all banners for Admin Dashboard
 * GET /api/v1/banners/admin
 */
exports.getAdminBanners = async (req, res, next) => {
  try {
    const banners = await Banner.find().sort({ displayOrder: 1, createdAt: -1 });
    res.status(200).json({
      success: true,
      count: banners.length,
      data: banners,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Create new promotional banner (Admin)
 * POST /api/v1/banners/admin
 */
exports.createBanner = async (req, res, next) => {
  try {
    const body = { ...req.body };
    const normCity = normalizeCity(body.city);
    if (body.isGlobal === undefined) {
      body.isGlobal = !normCity && (!Array.isArray(body.cities) || body.cities.length === 0);
    }
    if (normCity && (!Array.isArray(body.cities) || body.cities.length === 0)) {
      body.cities = [normCity];
    }
    const banner = await Banner.create(body);
    await clearBannerCache();
    res.status(201).json({
      success: true,
      data: banner,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update banner (Admin)
 * PUT /api/v1/banners/admin/:id
 */
exports.updateBanner = async (req, res, next) => {
  try {
    const body = { ...req.body };
    if (body.city !== undefined) {
      const normCity = normalizeCity(body.city);
      body.cities = normCity ? [normCity] : [];
      if (body.isGlobal === undefined) {
        body.isGlobal = !normCity;
      }
    }
    const banner = await Banner.findByIdAndUpdate(req.params.id, body, {
      new: true,
      runValidators: true,
    });

    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    await clearBannerCache();

    res.status(200).json({
      success: true,
      data: banner,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete banner (Admin)
 * DELETE /api/v1/banners/admin/:id
 */
exports.deleteBanner = async (req, res, next) => {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    await clearBannerCache();

    res.status(200).json({
      success: true,
      message: 'Banner deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Track banner click
 * POST /api/v1/banners/:id/click
 */
exports.trackBannerClick = async (req, res, next) => {
  try {
    // Validate that the ID is a real MongoDB ObjectId before querying.
    // Fallback/placeholder banner IDs (e.g. "b-1", "1", "2") are silently ignored
    // since click tracking is a best-effort, fire-and-forget operation.
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(200).json({ success: true });
    }
    await Banner.findByIdAndUpdate(req.params.id, { $inc: { clickCount: 1 } });
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};

// ── Salon-scoped Offer CRUD (Salon Panel) ───────────────────────────────────

function sanitizeSalonOfferPayload(body) {
  const payload = {};
  if (body.title !== undefined) payload.title = String(body.title).trim();
  if (body.subtitle !== undefined) payload.subtitle = String(body.subtitle).trim();
  if (body.details !== undefined) payload.details = String(body.details).trim();
  if (body.tag !== undefined) payload.tag = String(body.tag).trim() || 'SALON OFFER';
  if (body.ctaText !== undefined) payload.ctaText = String(body.ctaText).trim() || 'Book Now';
  if (body.imageUrl !== undefined) payload.imageUrl = String(body.imageUrl).trim();
  if (body.promoCode !== undefined) {
    const code = String(body.promoCode).trim().toUpperCase();
    payload.promoCode = code || undefined;
  }
  if (body.discountPercentage !== undefined) {
    const pct = Number(body.discountPercentage);
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
      const err = new Error('Discount percentage must be between 1 and 90');
      err.statusCode = 400;
      throw err;
    }
    payload.discountPercentage = Math.round(pct);
  }
  if (body.city !== undefined) payload.city = String(body.city).trim();
  if (body.isActive !== undefined) payload.isActive = Boolean(body.isActive);
  if (body.startDate !== undefined) payload.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.endDate !== undefined) payload.endDate = body.endDate ? new Date(body.endDate) : null;
  return payload;
}

exports.getMySalonOffers = async (req, res, next) => {
  try {
    const salonId = req.user?.salonId;
    if (!salonId) {
      return res.status(403).json({ success: false, message: 'No salon associated with this account' });
    }
    const offers = await Banner.find({ salonId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: offers.length, data: offers });
  } catch (error) {
    next(error);
  }
};

exports.createMySalonOffer = async (req, res, next) => {
  try {
    const salonId = req.user?.salonId;
    if (!salonId) {
      return res.status(403).json({ success: false, message: 'No salon associated with this account' });
    }

    const payload = sanitizeSalonOfferPayload(req.body);
    if (!payload.title) {
      return res.status(400).json({ success: false, message: 'Offer title is required' });
    }
    if (!payload.discountPercentage) {
      return res.status(400).json({ success: false, message: 'Discount percentage (1-90) is required' });
    }

    const salon = await Salon.findById(salonId).select('name');
    const { cities: branchCities, primaryCity } = await getSalonBranchCities(salonId);
    const explicitNorm = normalizeCity(payload.city);
    const cities = explicitNorm ? [explicitNorm] : branchCities;

    const offer = await Banner.create({
      ...payload,
      tag: payload.tag || 'SALON OFFER',
      ctaText: payload.ctaText || 'Book Now',
      salonId,
      salonName: salon?.name || null,
      city: payload.city || primaryCity || '',
      cities,
      isGlobal: false,
      targetType: 'SALON',
      targetId: String(salonId),
      createdByRole: 'salon',
    });

    await clearBannerCache();
    res.status(201).json({ success: true, data: offer });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

exports.updateMySalonOffer = async (req, res, next) => {
  try {
    const salonId = req.user?.salonId;
    if (!salonId) {
      return res.status(403).json({ success: false, message: 'No salon associated with this account' });
    }

    const payload = sanitizeSalonOfferPayload(req.body);
    const { cities: branchCities, primaryCity } = await getSalonBranchCities(salonId);
    const explicitNorm = normalizeCity(payload.city);
    payload.cities = explicitNorm ? [explicitNorm] : branchCities;
    if (!payload.city && primaryCity) payload.city = primaryCity;
    payload.isGlobal = false;

    const offer = await Banner.findOneAndUpdate(
      { _id: req.params.id, salonId },
      payload,
      { new: true, runValidators: true }
    );

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    await clearBannerCache();
    res.status(200).json({ success: true, data: offer });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

exports.deleteMySalonOffer = async (req, res, next) => {
  try {
    const salonId = req.user?.salonId;
    if (!salonId) {
      return res.status(403).json({ success: false, message: 'No salon associated with this account' });
    }

    const offer = await Banner.findOneAndDelete({ _id: req.params.id, salonId });
    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    await clearBannerCache();
    res.status(200).json({ success: true, message: 'Offer deleted successfully' });
  } catch (error) {
    next(error);
  }
};
