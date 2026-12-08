// salon-api/tests/offerConditions.test.js
const {
  computeOfferStatus,
  validateOfferPayloadRules,
  evaluateOfferConditions,
} = require('../src/utils/offerConditions');

describe('Offer Management Rules & Condition Functions', () => {
  const now = new Date('2026-12-15T10:00:00.000Z');

  test('computeOfferStatus handles Paused, Upcoming, Expired, Limit Reached, and Active', () => {
    expect(computeOfferStatus({ isActive: false }, now)).toBe('Paused');
    expect(
      computeOfferStatus({ isActive: true, customerLimit: 10, usedCount: 10 }, now)
    ).toBe('Limit Reached / Expired');
    expect(
      computeOfferStatus(
        { isActive: true, endDate: '2026-12-10T00:00:00.000Z' },
        now
      )
    ).toBe('Expired');
    expect(
      computeOfferStatus(
        { isActive: true, startDate: '2026-12-20T00:00:00.000Z' },
        now
      )
    ).toBe('Upcoming');
    expect(
      computeOfferStatus(
        {
          isActive: true,
          startDate: '2026-12-10T00:00:00.000Z',
          endDate: '2026-12-31T00:00:00.000Z',
          customerLimit: 100,
          usedCount: 5,
        },
        now
      )
    ).toBe('Active');
  });

  test('validateOfferPayloadRules enforces business rules', () => {
    expect(validateOfferPayloadRules({ offerType: 'percentage', discountValue: 0 }).valid).toBe(false);
    expect(validateOfferPayloadRules({ offerType: 'percentage', discountValue: 105 }).valid).toBe(false);
    expect(
      validateOfferPayloadRules({ offerType: 'fixed', discountValue: 400, minBill: 300 }).valid
    ).toBe(false);
    expect(
      validateOfferPayloadRules({ offerType: 'percentage', discountValue: 20, promoCode: 'HAIR 20' }).valid
    ).toBe(false);
    expect(
      validateOfferPayloadRules({
        offerType: 'percentage',
        discountValue: 20,
        startDate: '2026-12-20',
        endDate: '2026-12-10',
      }).valid
    ).toBe(false);
    expect(
      validateOfferPayloadRules({
        offerType: 'percentage',
        discountValue: 20,
        minBill: 300,
        maxDiscount: 100,
        promoCode: 'HAIR20',
        startDate: '2026-12-10',
        endDate: '2026-12-31',
        customerLimit: 1000,
      }).valid
    ).toBe(true);
  });

  test('evaluateOfferConditions enforces minBill, maxDiscount cap, fixed discount, applicableServiceIds, and one-time use', () => {
    const pctOffer = {
      isActive: true,
      offerType: 'percentage',
      discountValue: 20,
      minBill: 300,
      maxDiscount: 100,
      applicableServiceIds: ['svc1', 'svc2'],
      oneTimePerCustomer: true,
    };

    // Below minBill (₹200 = 20000 paise < ₹300)
    const lowBill = evaluateOfferConditions({
      offer: pctOffer,
      totalAmountPaise: 20000,
      selectedServiceIds: ['svc1'],
      now,
    });
    expect(lowBill.eligible).toBe(false);
    expect(lowBill.reason).toMatch(/Minimum bill/);

    // Non-matching service
    const wrongSvc = evaluateOfferConditions({
      offer: pctOffer,
      totalAmountPaise: 50000,
      selectedServiceIds: ['svc99'],
      now,
    });
    expect(wrongSvc.eligible).toBe(false);
    expect(wrongSvc.reason).toMatch(/not applicable/);

    // Already used once
    const repeatUse = evaluateOfferConditions({
      offer: pctOffer,
      totalAmountPaise: 50000,
      selectedServiceIds: ['svc1'],
      customerRedemptionsCount: 1,
      now,
    });
    expect(repeatUse.eligible).toBe(false);
    expect(repeatUse.reason).toMatch(/once per customer/);

    // Capped by maxDiscount (20% of ₹1000 = ₹200, capped at ₹100 = 10000 paise)
    const capped = evaluateOfferConditions({
      offer: pctOffer,
      totalAmountPaise: 100000,
      selectedServiceIds: ['svc2'],
      now,
    });
    expect(capped.eligible).toBe(true);
    expect(capped.discountAmountPaise).toBe(10000);
    expect(capped.finalPayablePaise).toBe(90000);

    // Fixed discount ₹100 on ₹500
    const fixedOffer = {
      isActive: true,
      offerType: 'fixed',
      discountValue: 100,
      minBill: 300,
      oneTimePerCustomer: true,
    };
    const fixedRes = evaluateOfferConditions({
      offer: fixedOffer,
      totalAmountPaise: 50000,
      now,
    });
    expect(fixedRes.eligible).toBe(true);
    expect(fixedRes.discountAmountPaise).toBe(10000);
    expect(fixedRes.finalPayablePaise).toBe(40000);
  });
});
