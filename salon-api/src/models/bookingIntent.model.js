const mongoose = require('mongoose')
const publicIdPlugin = require('../plugins/publicIdPlugin')
const { PUBLIC_ID_PREFIXES } = require('../utils/publicId')

// BookingIntent = a slot the customer selected but has not booked yet.
//
// Created when a logged-in customer picks a slot in the booking screen. The
// selected slot is held (Slot.status = RESERVED) while the intent is ACTIVE.
// A cron sweep sends one reminder after the configured delay, unless the
// customer has booked anything anywhere in the meantime.
//
// Only one ACTIVE intent is allowed per customer, so a new slot selection
// updates the existing document instead of accumulating drafts.

const bookingIntentSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer is required'],
    },

    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Salon',
      required: [true, 'Salon is required'],
    },

    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch is required'],
    },

    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Staff is required'],
    },

    serviceIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Service',
        required: true,
      },
    ],

    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Slot',
      required: [true, 'Slot is required'],
    },

    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },

    startTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Time must be in HH:MM format'],
    },

    endTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Time must be in HH:MM format'],
    },

    // ACTIVE    — selection is being held, reminder pending
    // REMINDED  — reminder sent, hold still active during the grace period
    // CONVERTED — customer completed a booking (any salon)
    // SUPPRESSED — customer booked elsewhere, so the reminder was skipped
    // EXPIRED   — slot passed or hold released without a booking
    // CANCELLED — customer explicitly cleared the selection
    status: {
      type: String,
      enum: [
        'ACTIVE',
        'REMINDED',
        'CONVERTED',
        'SUPPRESSED',
        'EXPIRED',
        'CANCELLED',
      ],
      default: 'ACTIVE',
      index: true,
    },

    // when the current selection was made (updated when the slot changes)
    selectedAt: {
      type: Date,
      default: Date.now,
    },

    // when this intent document was first created; used for suppression so a
    // booking made after the first selection always wins
    firstSelectedAt: {
      type: Date,
      default: Date.now,
    },

    remindAt: {
      type: Date,
      required: true,
    },

    // when the slot hold should be released if no booking happened
    holdExpiresAt: {
      type: Date,
      required: true,
    },

    remindedAt: {
      type: Date,
      default: null,
    },

    // set while the sweeper is processing this intent; prevents duplicate
    // reminders when multiple API replicas run cron
    reminderClaimedAt: {
      type: Date,
      default: null,
    },

    convertedAppointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },

    convertedAt: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    expiredAt: {
      type: Date,
      default: null,
    },

    suppressedAt: {
      type: Date,
      default: null,
    },

    suppressionReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
)

// hot path for the sweeper
bookingIntentSchema.index({ status: 1, remindAt: 1 })
bookingIntentSchema.index({ status: 1, holdExpiresAt: 1 })

// a customer can only have one live intent at a time
bookingIntentSchema.index(
  { customerId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
)

bookingIntentSchema.plugin(publicIdPlugin, {
  prefix: PUBLIC_ID_PREFIXES.bookingIntent,
})

module.exports = mongoose.model('BookingIntent', bookingIntentSchema)
