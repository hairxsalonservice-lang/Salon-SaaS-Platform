// salon-api/src/controllers/banner.controller.js
const mongoose = require('mongoose');
const Banner = require('../models/Banner');
const Salon = require('../models/salon.model');
const Branch = require('../models/branch.model');
const Appointment = require('../models/appointment.model');
const { getCache, setCache, delCachePattern } = require('../services/cache.service');
const { normalizeCitySlug, getCityAliases } = require('../utils/city');
const {
  READY_TO_USE_TERMS,
  computeOfferStatus,
  validateOfferPayloadRules,
  evaluateOfferConditions,
} = require('../utils/offerConditions');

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
    const normalizedCityKey = city ? (normalizeCity(city) || String(city).trim().toLowerCase().slice(0, 64)) : 'all';
    const cacheKey = `banners:active:${normalizedCityKey}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        cached: true,
        count: cached.length,
        data: cached,
      });
    }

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
    const banners = await Banner.find(query).sort({ displayOrder: 1, createdAt: -1 }).limit(50).lean();

    setCache(cacheKey, banners, 120).catch(() => {});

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
            { salonId: null, $or: [{ discountPercentage: { $gt: 0 } }, { discountValue: { $gt: 0 } }] },
            { salonId: { $exists: false }, $or: [{ discountPercentage: { $gt: 0 } }, { discountValue: { $gt: 0 } }] },
            { isGlobal: true, $or: [{ discountPercentage: { $gt: 0 } }, { discountValue: { $gt: 0 } }] },
          ],
        },
      ],
    })
      .sort({ salonId: -1, discountPercentage: -1, discountValue: -1, displayOrder: 1, createdAt: -1 })
      .lean();

    const activeOffers = offers
      .map((o) => ({ ...o, computedStatus: computeOfferStatus(o) }))
      .filter((o) => o.computedStatus === 'Active');

    res.status(200).json({
      success: true,
      count: activeOffers.length,
      data: activeOffers,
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
    const { promoCode, offerId, salonId, totalAmount = 0, serviceIds = [] } = req.body;
    const normalizedCode = typeof promoCode === 'string' ? promoCode.trim().toUpperCase() : '';
    if (!normalizedCode && !offerId) {
      return res.status(400).json({ success: false, message: 'Promo code or offerId is required' });
    }

    let offer = null;
    if (offerId && mongoose.Types.ObjectId.isValid(String(offerId))) {
      offer = await Banner.findById(offerId);
    } else {
      const escaped = normalizedCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const candidates = await Banner.find({
        promoCode: new RegExp(`^${escaped}$`, 'i'),
      }).sort({ createdAt: -1 });

      // Prefer an offer belonging to this salon, otherwise allow platform-wide (salonId: null)
      const salonMatch = salonId
        ? candidates.find((b) => b.salonId && String(b.salonId) === String(salonId))
        : null;
      const platformMatch = candidates.find((b) => !b.salonId);
      offer = salonMatch || platformMatch;
    }

    if (!offer) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or expired promo code for this salon',
      });
    }

    let customerRedemptionsCount = 0;
    const callerUserId = req.user?.userId || null;
    if (callerUserId && offer.oneTimePerCustomer !== false) {
      customerRedemptionsCount = await Appointment.countDocuments({
        customerId: callerUserId,
        status: { $nin: ['CANCELLED', 'NO_SHOW'] },
        $or: [
          { appliedOfferId: offer._id },
          ...(offer.promoCode ? [{ appliedPromoCode: String(offer.promoCode).trim().toUpperCase() }] : []),
        ],
      });
    }

    const evaluation = evaluateOfferConditions({
      offer,
      totalAmountPaise: totalAmount,
      selectedServiceIds: Array.isArray(serviceIds) ? serviceIds : [],
      customerRedemptionsCount,
    });

    if (!evaluation.eligible) {
      return res.status(400).json({
        success: false,
        message: evaluation.reason || 'Offer conditions not met for this booking',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        bannerId: offer._id,
        title: offer.title,
        details: offer.details || '',
        promoCode: (offer.promoCode || normalizedCode).trim().toUpperCase(),
        offerType: evaluation.offerType,
        discountValue: evaluation.discountValue,
        discountPercentage:
          evaluation.offerType === 'percentage' ? evaluation.discountValue : 0,
        minBill: Number(offer.minBill) || 0,
        maxDiscount: offer.maxDiscount || null,
        customerLimit: offer.customerLimit || null,
        usedCount: Number(offer.usedCount) || 0,
        applicableServiceIds: offer.applicableServiceIds || [],
        termsAndConditions: offer.termsAndConditions?.length
          ? offer.termsAndConditions
          : READY_TO_USE_TERMS,
        customTermsNote: offer.customTermsNote || '',
        discountAmount: evaluation.discountAmountPaise,
        finalAmount: evaluation.finalPayablePaise,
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
const ALLOWED_ADMIN_BANNER_FIELDS = [
  'title',
  'subtitle',
  'details',
  'tag',
  'ctaText',
  'imageUrl',
  'promoCode',
  'discountPercentage',
  'city',
  'cities',
  'isGlobal',
  'isActive',
  'priority',
  'startDate',
  'endDate',
  'salonId',
  'targetType',
  'actionType',
  'actionTarget',
  'backgroundColor',
  'textColor',
];

function pickAdminBannerFields(raw = {}) {
  const picked = {};
  for (const field of ALLOWED_ADMIN_BANNER_FIELDS) {
    if (raw[field] !== undefined) picked[field] = raw[field];
  }
  return picked;
}

exports.createBanner = async (req, res, next) => {
  try {
    const body = pickAdminBannerFields(req.body);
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
    const body = pickAdminBannerFields(req.body);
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

function sanitizeSalonOfferPayload(body, { isCreate = false } = {}) {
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

  const offerType = body.offerType === 'fixed' ? 'fixed' : 'percentage';
  payload.offerType = offerType;

  if (body.discountValue !== undefined || body.discountPercentage !== undefined) {
    const rawVal =
      body.discountValue !== undefined
        ? Number(body.discountValue)
        : Number(body.discountPercentage);
    payload.discountValue = rawVal;
    payload.discountPercentage = offerType === 'percentage' ? Math.round(rawVal) : 0;
  }

  if (body.minBill !== undefined) {
    payload.minBill = body.minBill === '' || body.minBill === null ? 0 : Number(body.minBill);
  }
  if (body.maxDiscount !== undefined) {
    payload.maxDiscount =
      body.maxDiscount === '' || body.maxDiscount === null ? null : Number(body.maxDiscount);
  }
  if (Array.isArray(body.applicableServiceIds)) {
    payload.applicableServiceIds = body.applicableServiceIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(String(id))
    );
  }
  if (body.customerLimit !== undefined) {
    payload.customerLimit =
      body.customerLimit === '' || body.customerLimit === null
        ? null
        : parseInt(body.customerLimit, 10);
  }
  if (body.oneTimePerCustomer !== undefined) {
    payload.oneTimePerCustomer = Boolean(body.oneTimePerCustomer);
  }
  if (Array.isArray(body.termsAndConditions)) {
    payload.termsAndConditions = body.termsAndConditions
      .map((t) => String(t).trim())
      .filter(Boolean);
  } else if (isCreate) {
    payload.termsAndConditions = READY_TO_USE_TERMS;
  }
  if (body.customTermsNote !== undefined) {
    payload.customTermsNote = String(body.customTermsNote).trim();
  }

  if (body.city !== undefined) payload.city = String(body.city).trim();
  if (body.isActive !== undefined) payload.isActive = Boolean(body.isActive);
  if (body.startDate !== undefined) payload.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.endDate !== undefined) payload.endDate = body.endDate ? new Date(body.endDate) : null;

  const check = validateOfferPayloadRules(payload);
  if (!check.valid) {
    const err = new Error(check.message);
    err.statusCode = 400;
    throw err;
  }

  return payload;
}

exports.getMySalonOffers = async (req, res, next) => {
  try {
    const salonId = req.user?.salonId;
    if (!salonId) {
      return res.status(403).json({ success: false, message: 'No salon associated with this account' });
    }
    const offers = await Banner.find({ salonId }).sort({ createdAt: -1 }).lean();
    const withStatus = offers.map((o) => ({
      ...o,
      computedStatus: computeOfferStatus(o),
    }));
    res.status(200).json({ success: true, count: withStatus.length, data: withStatus });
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

    const payload = sanitizeSalonOfferPayload(req.body, { isCreate: true });
    if (!payload.title) {
      return res.status(400).json({ success: false, message: 'Offer title is required' });
    }

    if (payload.promoCode) {
      const escaped = payload.promoCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const dup = await Banner.findOne({
        salonId,
        promoCode: new RegExp(`^${escaped}$`, 'i'),
      }).lean();
      if (dup) {
        return res.status(400).json({
          success: false,
          message: `Coupon code "${payload.promoCode}" already exists for your salon`,
        });
      }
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
      auditLog: [
        {
          action: 'created',
          changedBy: req.user?.userId || null,
          changedAt: new Date(),
          summary: `Created ${payload.offerType} offer (${payload.discountValue})`,
        },
      ],
    });

    await clearBannerCache();
    res.status(201).json({
      success: true,
      data: { ...offer.toObject(), computedStatus: computeOfferStatus(offer) },
    });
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

    const payload = sanitizeSalonOfferPayload(req.body, { isCreate: false });
    if (payload.promoCode) {
      const escaped = payload.promoCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const dup = await Banner.findOne({
        salonId,
        _id: { $ne: req.params.id },
        promoCode: new RegExp(`^${escaped}$`, 'i'),
      }).lean();
      if (dup) {
        return res.status(400).json({
          success: false,
          message: `Coupon code "${payload.promoCode}" is already used by another offer`,
        });
      }
    }

    const { cities: branchCities, primaryCity } = await getSalonBranchCities(salonId);
    const explicitNorm = normalizeCity(payload.city);
    payload.cities = explicitNorm ? [explicitNorm] : branchCities;
    if (!payload.city && primaryCity) payload.city = primaryCity;
    payload.isGlobal = false;

    const offer = await Banner.findOneAndUpdate(
      { _id: req.params.id, salonId },
      {
        $set: payload,
        $push: {
          auditLog: {
            action: 'updated',
            changedBy: req.user?.userId || null,
            changedAt: new Date(),
            summary: `Updated offer fields (${Object.keys(payload).join(', ')})`,
          },
        },
      },
      { new: true, runValidators: true }
    );

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    await clearBannerCache();
    res.status(200).json({
      success: true,
      data: { ...offer.toObject(), computedStatus: computeOfferStatus(offer) },
    });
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
