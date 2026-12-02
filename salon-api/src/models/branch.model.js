const mongoose = require('mongoose')
const publicIdPlugin = require("../plugins/publicIdPlugin");
const { PUBLIC_ID_PREFIXES } = require("../utils/publicId");
const tenantPlugin = require('../utils/tenantPlugin')
const { normalizeCitySlug } = require('../utils/city')
const { generateOwnerCode, generateBranchCode } = require('../utils/entityCodes')

// Branch = a single physical location of a salon
// Each branch has its own address, services, staff, and slots
// e.g. "Glamour Studios — Bandra" and "Glamour Studios — Andheri"

const branchSchema = new mongoose.Schema(
  {
    // which salon org this branch belongs to
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon reference is required']
    },

    name: {
      type: String,
      required: [true, 'Branch name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters']
    },

    // ================================
    // Address — embedded document
    // ================================
    // we embed address directly instead of a separate collection
    // because address only belongs to one branch, never shared
    address: {
      street: {
        type: String,
        required: [true, 'Street is required'],
        trim: true
      },
      city: {
        type: String,
        required: [true, 'City is required'],
        trim: true
      },
      state: {
        type: String,
        required: [true, 'State is required'],
        trim: true
      },
      pincode: {
        type: String,
        required: [true, 'Pincode is required'],
        trim: true
      },
      country: {
        type: String,
        default: 'India',
        trim: true
      },
      // geo coordinates for map integration later
      coordinates: {
        lat: { type: Number, default: null },
        lng: { type: Number, default: null }
      }
    },

    contactPhone: {
      type: String,
      required: [true, 'Branch contact phone is required'],
      trim: true
    },

    contactEmail: {
      type: String,
      lowercase: true,
      trim: true
    },

    // ================================
    // Working Hours
    // ================================
    // stored as array of 7 days (0=Sunday ... 6=Saturday)
    workingHours: {
      type: [
        {
          day: {
            type: Number,
            min: 0,
            max: 6,
            required: true
          },
          isOpen: {
            type: Boolean,
            default: true
          },
          openTime: {
            type: String,
            default: '09:00'
          },
          closeTime: {
            type: String,
            default: '21:00'
          }
        }
      ],
      default: [
        { day: 0, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 1, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 2, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 3, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 4, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 5, isOpen: true, openTime: '09:00', closeTime: '21:00' },
        { day: 6, isOpen: true, openTime: '09:00', closeTime: '21:00' }
      ]
    },

    // ================================
    // Slot Configuration
    // ================================
    // how long is each appointment slot in minutes
    // e.g. 60 means slots are 10:00, 11:00, 12:00 ...
    slotDurationMinutes: {
      type: Number,
      default: 60,
      min: [15, 'Minimum slot duration is 15 minutes'],
      max: [240, 'Maximum slot duration is 240 minutes']
    },

    // how many days in advance can customers book
    advanceBookingDays: {
      type: Number,
      default: 30
    },

    // assigned manager for this branch
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },

    isActive: {
      type: Boolean,
      default: true
    },
    deactivatedByAdmin: {
      type: Boolean,
      default: false
    },
    adminDeactivationReason: {
      type: String,
      default: null,
      trim: true
    },
    adminDeactivatedAt: {
      type: Date,
      default: null
    },

    // normalized lowercase city used for exact-match (index-friendly) queries
    // the public browse endpoints filter by city — regex on address.city
    // cannot use an index, this slug can
    citySlug: {
      type: String,
      default: null,
      lowercase: true,
      trim: true
    },

    // Interconnected unique codes linking every branch to its owner
    ownerCode: {
      type: String,
      trim: true,
      uppercase: true
    },
    branchCode: {
      type: String,
      trim: true,
      uppercase: true
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
)

// keep citySlug and interconnected branchCode/ownerCode in sync on save
branchSchema.pre('save', async function () {
  const city = this.address && this.address.city
  this.citySlug = city ? (normalizeCitySlug(String(city)) || String(city).toLowerCase().trim()) : null

  if ((!this.branchCode || !this.ownerCode) && this.salonId) {
    const Salon = mongoose.models.Salon
    const User = mongoose.models.User
    if (!Salon || !User) return
    const salon = await Salon.findById(this.salonId).select('owner').lean()
    if (salon?.owner) {
      const owner = await User.findById(salon.owner)
      if (owner) {
        if (!owner.ownerCode) {
          owner.ownerCode = await generateOwnerCode(User)
          await owner.save()
        }
        if (!this.ownerCode) this.ownerCode = owner.ownerCode
        if (!this.branchCode) {
          this.branchCode = await generateBranchCode(owner.ownerCode, this.constructor)
        }
      }
    }
  }
})

// ================================
// Indexes
// ================================
branchSchema.index({ salonId: 1 })
branchSchema.index({ salonId: 1, isActive: 1 })
// city filter drives salons/homescreens — exact match on slug can use the index
branchSchema.index({ citySlug: 1, isActive: 1 })
branchSchema.index({ branchCode: 1 }, { unique: true, sparse: true })
branchSchema.index({ ownerCode: 1 })
branchSchema.plugin(tenantPlugin)

branchSchema.plugin(publicIdPlugin, { prefix: PUBLIC_ID_PREFIXES.branch });

module.exports = mongoose.model('Branch', branchSchema)