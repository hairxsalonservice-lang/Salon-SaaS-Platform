// salon-api/src/utils/offerConditions.js

const READY_TO_USE_TERMS = [
  'Offer Validity: Valid only between the start date and expiry date mentioned in offer details.',
  'Offer Eligibility: Valid only for customers booking eligible services through the HairX Salon app.',
  'One-Time Use: Each customer can use this offer once unless stated otherwise in offer details.',
  'Non-Transferable: This offer cannot be transferred to another customer.',
  'No Cash Exchange: This offer or discount cannot be converted into cash.',
  'Other Offers: Cannot be combined with any other discount or offer unless explicitly allowed.',
  'Selected Services: Valid only on the eligible services listed in the offer.',
  'Booking Requirement: Customer must select/apply the offer at the time of booking.',
  'Cancellation: On cancellation or reschedule, offer treatment follows the salon cancellation policy.',
  'Salon Rights: Salon may modify, pause, or cancel the offer for future use without affecting confirmed bookings.',
  'Final Price: Final payable amount after discount is shown before booking confirmation.',
  'Customer Limit: Offer becomes unavailable automatically once the redemption limit is reached.',
  'Support & Disputes: Contact the salon owner or HairX Salon support for offer-related queries.',
];

/**
 * Computes the live offer status per Section 8 of the Offer Management spec:
 * - Paused: owner manually paused (isActive === false)
 * - Limit Reached / Expired: customerLimit > 0 and usedCount >= customerLimit
 * - Expired: endDate < now
 * - Upcoming: startDate > now
 * - Active: otherwise
 */
function computeOfferStatus(offer, now = new Date()) {
  if (!offer) return 'Expired';
  if (offer.isActive === false) return 'Paused';

  const limit = Number(offer.customerLimit);
  const used = Number(offer.usedCount) || 0;
  if (Number.isFinite(limit) && limit > 0 && used >= limit) {
    return 'Limit Reached / Expired';
  }

  if (offer.endDate) {
    const end = new Date(offer.endDate);
    if (!Number.isNaN(end.getTime()) && now > end) {
      return 'Expired';
    }
  }

  if (offer.startDate) {
    const start = new Date(offer.startDate);
    if (!Number.isNaN(start.getTime()) && now < start) {
      return 'Upcoming';
    }
  }

  return 'Active';
}

/**
 * Validates create/update offer payload against Section 7 Business Rules:
 * - Offer name, offer type, discount value, and validity dates rules
 * - Expiry date cannot be before start date
 * - Percentage discount > 0 and <= 100
 * - Fixed discount > 0 and <= minBill (when minBill is set)
 * - Max discount > 0 when set
 * - Coupon code has no spaces and uses letters/numbers/_/-
 * - Customer limit >= 1 when set
 */
function validateOfferPayloadRules(payload = {}) {
  const offerType = payload.offerType || 'percentage';
  if (!['percentage', 'fixed'].includes(offerType)) {
    return { valid: false, message: 'Offer type must be percentage or fixed' };
  }

  const rawValue =
    payload.discountValue !== undefined
      ? Number(payload.discountValue)
      : Number(payload.discountPercentage);

  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return { valid: false, message: 'Discount value must be greater than 0' };
  }

  if (offerType === 'percentage' && rawValue > 100) {
    return { valid: false, message: 'Percentage discount cannot exceed 100%' };
  }

  const minBill = payload.minBill !== undefined && payload.minBill !== null && payload.minBill !== ''
    ? Number(payload.minBill)
    : 0;
  if (!Number.isFinite(minBill) || minBill < 0) {
    return { valid: false, message: 'Minimum bill must be 0 or greater' };
  }

  if (offerType === 'fixed' && minBill > 0 && rawValue > minBill) {
    return {
      valid: false,
      message: 'Fixed discount cannot exceed the minimum bill amount',
    };
  }

  if (payload.maxDiscount !== undefined && payload.maxDiscount !== null && payload.maxDiscount !== '') {
    const maxDisc = Number(payload.maxDiscount);
    if (!Number.isFinite(maxDisc) || maxDisc <= 0) {
      return { valid: false, message: 'Maximum discount must be greater than 0' };
    }
  }

  if (payload.promoCode !== undefined && payload.promoCode !== null && String(payload.promoCode).trim() !== '') {
    const code = String(payload.promoCode).trim().toUpperCase();
    if (/\s/.test(code) || !/^[A-Z0-9_-]+$/.test(code)) {
      return {
        valid: false,
        message: 'Coupon code must contain only letters, numbers, hyphens, or underscores without spaces',
      };
    }
  }

  if (payload.startDate && payload.endDate) {
    const start = new Date(payload.startDate);
    const end = new Date(payload.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return { valid: false, message: 'Invalid start or expiry date' };
    }
    if (end < start) {
      return { valid: false, message: 'Expiry date cannot be before start date' };
    }
  }

  if (payload.customerLimit !== undefined && payload.customerLimit !== null && payload.customerLimit !== '') {
    const limit = Number(payload.customerLimit);
    if (!Number.isInteger(limit) || limit < 1) {
      return { valid: false, message: 'Customer limit must be a positive whole number' };
    }
  }

  return { valid: true };
}

/**
 * Evaluates whether an offer can be applied to a specific booking and computes
 * the exact discount & final payable amount (in paise).
 *
 * @param {Object} params
 * @param {Object} params.offer - Banner/Offer document
 * @param {number} params.totalAmountPaise - Original booking subtotal in paise
 * @param {string[]} [params.selectedServiceIds] - IDs of services in the booking
 * @param {number} [params.customerRedemptionsCount] - Past non-cancelled uses by this customer
 * @param {Date} [params.now]
 */
function evaluateOfferConditions({
  offer,
  totalAmountPaise = 0,
  eligibleAmountPaise = null,
  selectedServiceIds = [],
  customerRedemptionsCount = 0,
  now = new Date(),
}) {
  if (!offer) {
    return { eligible: false, reason: 'Offer not found', discountAmountPaise: 0, finalPayablePaise: Math.max(0, totalAmountPaise), status: 'Expired' };
  }

  const status = computeOfferStatus(offer, now);
  if (status !== 'Active') {
    const statusReasons = {
      Paused: 'This offer is currently paused',
      Upcoming: 'This offer has not started yet',
      Expired: 'This offer has expired',
      'Limit Reached / Expired': 'This offer has reached its maximum customer redemption limit',
    };
    return {
      eligible: false,
      reason: statusReasons[status] || 'Offer is not active',
      discountAmountPaise: 0,
      finalPayablePaise: Math.max(0, totalAmountPaise),
      status,
    };
  }

  if (offer.oneTimePerCustomer !== false && Number(customerRedemptionsCount) > 0) {
    return {
      eligible: false,
      reason: 'This offer can only be used once per customer',
      discountAmountPaise: 0,
      finalPayablePaise: Math.max(0, totalAmountPaise),
      status,
    };
  }

  const applicableIds = Array.isArray(offer.applicableServiceIds)
    ? offer.applicableServiceIds.map((id) => String(id))
    : [];
  const selectedIds = Array.isArray(selectedServiceIds)
    ? selectedServiceIds.map((id) => String(id))
    : [];

  if (applicableIds.length > 0) {
    const hasMatchingService =
      selectedIds.length > 0 && selectedIds.some((id) => applicableIds.includes(id));
    if (!hasMatchingService) {
      return {
        eligible: false,
        reason: 'This offer is not applicable to the selected services',
        discountAmountPaise: 0,
        finalPayablePaise: Math.max(0, totalAmountPaise),
        status,
      };
    }
  }

  const basePaise = Math.max(0, Math.round(Number(totalAmountPaise) || 0));
  const discountBasePaise =
    applicableIds.length > 0 && eligibleAmountPaise !== null && eligibleAmountPaise !== undefined
      ? Math.min(basePaise, Math.max(0, Math.round(Number(eligibleAmountPaise) || 0)))
      : basePaise;
  const minBillInr = Number(offer.minBill) || 0;
  const minBillPaise = Math.round(minBillInr * 100);
  if (minBillPaise > 0 && basePaise < minBillPaise) {
    return {
      eligible: false,
      reason: `Minimum bill of ₹${minBillInr} is required for this offer`,
      discountAmountPaise: 0,
      finalPayablePaise: basePaise,
      status,
    };
  }

  const offerType = offer.offerType === 'fixed' ? 'fixed' : 'percentage';
  const rawValue =
    offer.discountValue !== undefined && offer.discountValue !== null
      ? Number(offer.discountValue)
      : Number(offer.discountPercentage) || 0;

  let discountAmountPaise = 0;
  if (offerType === 'fixed') {
    const fixedPaise = Math.max(0, Math.round(rawValue * 100));
    discountAmountPaise = Math.min(discountBasePaise, fixedPaise);
  } else {
    const pct = Math.max(0, Math.min(100, rawValue));
    discountAmountPaise = Math.round((discountBasePaise * pct) / 100);
    const maxDiscInr = Number(offer.maxDiscount);
    if (Number.isFinite(maxDiscInr) && maxDiscInr > 0) {
      discountAmountPaise = Math.min(discountAmountPaise, Math.round(maxDiscInr * 100));
    }
    discountAmountPaise = Math.min(discountBasePaise, discountAmountPaise);
  }

  return {
    eligible: discountAmountPaise > 0,
    reason: discountAmountPaise > 0 ? null : 'Offer provides no discount for this booking',
    discountAmountPaise,
    finalPayablePaise: Math.max(0, basePaise - discountAmountPaise),
    offerType,
    discountValue: rawValue,
    status,
  };
}

module.exports = {
  READY_TO_USE_TERMS,
  computeOfferStatus,
  validateOfferPayloadRules,
  evaluateOfferConditions,
};
