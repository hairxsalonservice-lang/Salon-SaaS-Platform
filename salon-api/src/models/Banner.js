// salon-api/src/models/Banner.js
const mongoose = require('mongoose');
const publicIdPlugin = require("../plugins/publicIdPlugin");
const { PUBLIC_ID_PREFIXES } = require("../utils/publicId");

const bannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    subtitle: { type: String },
    details: { type: String },
    tag: { type: String, default: 'SPECIAL OFFER' },
    ctaText: { type: String, default: 'Claim discount' },
    imageUrl: { type: String },
    promoCode: { type: String },
    offerType: {
      type: String,
      enum: ['percentage', 'fixed'],
      default: 'percentage',
    },
    discountValue: { type: Number },
    discountPercentage: { type: Number },
    minBill: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: null },
    applicableServiceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
    customerLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    oneTimePerCustomer: { type: Boolean, default: true },
    termsAndConditions: [{ type: String }],
    customTermsNote: { type: String, default: '' },
    auditLog: [
      {
        action: { type: String },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
        summary: { type: String },
      },
    ],
    targetType: {
      type: String,
      enum: ['EXPLORE', 'CATEGORY', 'SALON', 'DISCOUNT'],
      default: 'EXPLORE',
    },
    targetId: { type: String },
    salonId: { type: mongoose.Schema.Types.ObjectId, ref: 'Salon', default: null },
    salonName: { type: String, default: null },
    createdByRole: { type: String, enum: ['superadmin', 'salon'], default: 'superadmin' },
    category: { type: String },
    city: { type: String },
    cities: [{ type: String, trim: true, lowercase: true }],
    isGlobal: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    displayOrder: { type: Number, default: 0 },
    startDate: { type: Date },
    endDate: { type: Date },
    clickCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

bannerSchema.index({ isActive: 1, displayOrder: 1 });
bannerSchema.index({ isActive: 1, startDate: 1, endDate: 1 });
bannerSchema.index({ salonId: 1, isActive: 1 });
bannerSchema.index({ isActive: 1, isGlobal: 1, cities: 1 });

bannerSchema.plugin(publicIdPlugin, { prefix: PUBLIC_ID_PREFIXES.banner });

module.exports = mongoose.model('Banner', bannerSchema);
