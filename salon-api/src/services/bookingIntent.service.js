const mongoose = require('mongoose')
const dayjs = require('dayjs')

const BookingIntent = require('../models/bookingIntent.model')
const Appointment = require('../models/appointment.model')
const Slot = require('../models/slot.model')
const Service = require('../models/service.model')
const User = require('../models/user.model')
const Salon = require('../models/salon.model')
const Branch = require('../models/branch.model')
const AppError = require('../utils/AppError')
const logger = require('../utils/logger')
const { delCachePattern } = require('./cache.service')
const { sendPushToUser } = require('./push.service')
const { notifyUser } = require('./notification.service')
const { sendBookingReminderEmail } = require('./email.service')
const {
  REMINDER_DELAY_MINUTES,
  SLOT_RESERVATION_TTL_MINUTES,
  REMINDER_SWEEP_BATCH_SIZE,
  REMINDER_CLAIM_STALE_MINUTES,
} = require('../config/bookingIntent')

const invalidateSlotCaches = async (branchId, date) => {
  if (!branchId || !date) return
  try {
    await delCachePattern(`branch:slots:${branchId}:${date}:*`)
    const branch = await Branch.findById(branchId).select('citySlug').lean()
    if (branch?.citySlug) {
      await delCachePattern(`initial_load:${branch.citySlug}:*`)
    }
  } catch (error) {
    logger.warn(`Booking intent cache invalidation failed: ${error.message}`)
  }
}

const releaseSlotHold = async (intent) => {
  if (!intent?.slotId || !intent?.customerId) return false

  try {
    const released = await Slot.findOneAndUpdate(
      {
        _id: intent.slotId,
        status: 'RESERVED',
        reservedBy: intent.customerId,
        appointmentId: null,
      },
      {
        $set: {
          status: 'AVAILABLE',
          reservedBy: null,
          reservedAt: null,
        },
      },
      { new: true },
    ).lean()

    if (released) {
      await invalidateSlotCaches(released.branchId, released.date)
    }

    return Boolean(released)
  } catch (error) {
    logger.warn(`Could not release held slot ${intent.slotId}: ${error.message}`)
    return false
  }
}

const expireIntent = async (intent, status, reason = null) => {
  await releaseSlotHold(intent)

  const update = {
    status,
    reminderClaimedAt: null,
  }

  if (status === 'SUPPRESSED') {
    update.suppressedAt = new Date()
    update.suppressionReason = reason
  } else if (status === 'EXPIRED') {
    update.expiredAt = new Date()
  }

  await BookingIntent.updateOne(
    { _id: intent._id, status: 'ACTIVE' },
    { $set: update },
  )
}

// ================================
// upsertBookingIntent
// ================================
// Called when a logged-in customer selects (or changes) a slot. Holds the slot
// for this customer and creates/updates their single ACTIVE intent.
const upsertBookingIntent = async ({
  customerId,
  slotId,
  serviceIds = [],
}) => {
  if (!mongoose.Types.ObjectId.isValid(String(slotId || ''))) {
    throw new AppError('Slot ID is required', 400)
  }

  const normalizedServiceIds = [
    ...new Set(
      (Array.isArray(serviceIds) ? serviceIds : [serviceIds])
        .filter(Boolean)
        .map(String),
    ),
  ]

  if (normalizedServiceIds.length === 0) {
    throw new AppError('At least one service is required', 400)
  }

  if (
    !normalizedServiceIds.every((id) =>
      mongoose.Types.ObjectId.isValid(String(id)),
    )
  ) {
    throw new AppError('Invalid service ID', 400)
  }

  const slot = await Slot.findById(slotId).lean()
  if (!slot) {
    throw new AppError('Slot not found', 404)
  }

  if (slot.status === 'BOOKED') {
    const booked = await Appointment.findOne({
      customerId,
      slotId: slot._id,
      status: { $in: ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] },
    })
      .select('_id')
      .lean()

    if (booked) {
      await BookingIntent.updateMany(
        { customerId, status: 'ACTIVE' },
        {
          $set: {
            status: 'CONVERTED',
            convertedAppointmentId: booked._id,
            convertedAt: new Date(),
            reminderClaimedAt: null,
          },
        },
      )
      return { intent: null, alreadyBooked: true }
    }

    throw new AppError('This slot is no longer available', 409)
  }

  if (['BLOCKED', 'COMPLETED'].includes(slot.status)) {
    throw new AppError('This slot is no longer available', 409)
  }

  if (dayjs(`${slot.date} ${slot.startTime}`).isBefore(dayjs())) {
    throw new AppError('Cannot hold a slot in the past', 400)
  }

  const services = await Service.find({
    _id: { $in: normalizedServiceIds },
    branchId: slot.branchId,
    isActive: true,
  })
    .select('_id')
    .lean()

  if (services.length !== normalizedServiceIds.length) {
    throw new AppError(
      'Selected service(s) are not available at this branch',
      404,
    )
  }

  const now = new Date()
  const staleReservationCutoff = new Date(
    now.getTime() - SLOT_RESERVATION_TTL_MINUTES * 60 * 1000,
  )

  if (
    slot.status === 'RESERVED' &&
    String(slot.reservedBy) !== String(customerId)
  ) {
    const isStale =
      slot.reservedAt &&
      slot.reservedAt < staleReservationCutoff &&
      !slot.appointmentId

    if (!isStale) {
      throw new AppError(
        'This slot is temporarily held by another customer',
        409,
      )
    }
  }

  const reservedSlot = await Slot.findOneAndUpdate(
    {
      _id: slot._id,
      $or: [
        { status: 'AVAILABLE' },
        { status: 'RESERVED', reservedBy: customerId, appointmentId: null },
        {
          status: 'RESERVED',
          reservedAt: { $lt: staleReservationCutoff },
          appointmentId: null,
        },
      ],
    },
    {
      $set: {
        status: 'RESERVED',
        reservedBy: customerId,
        reservedAt: now,
        appointmentId: null,
      },
    },
    { new: true },
  ).lean()

  if (!reservedSlot) {
    throw new AppError('This slot is no longer available', 409)
  }

  // The new slot is secured. Now replace the previous selection: release its
  // hold and close out a reminder that was already sent for a different slot.
  const previousIntents = await BookingIntent.find({
    customerId,
    status: { $in: ['ACTIVE', 'REMINDED'] },
  }).lean()

  for (const previous of previousIntents) {
    const sameSlot = String(previous.slotId) === String(slot._id)

    if (previous.status === 'REMINDED') {
      if (!sameSlot) {
        await releaseSlotHold(previous)
      }
      await BookingIntent.updateOne(
        { _id: previous._id, status: 'REMINDED' },
        { $set: { status: 'EXPIRED', expiredAt: now } },
      )
    } else if (!sameSlot) {
      await releaseSlotHold(previous)
    }
  }

  await invalidateSlotCaches(reservedSlot.branchId, reservedSlot.date)

  const remindAt = new Date(
    now.getTime() + REMINDER_DELAY_MINUTES * 60 * 1000,
  )
  const holdExpiresAt = new Date(
    now.getTime() + SLOT_RESERVATION_TTL_MINUTES * 60 * 1000,
  )

  const update = {
    $set: {
      salonId: reservedSlot.salonId,
      branchId: reservedSlot.branchId,
      staffId: reservedSlot.staffId,
      serviceIds: services.map((service) => service._id),
      slotId: reservedSlot._id,
      date: reservedSlot.date,
      startTime: reservedSlot.startTime,
      endTime: reservedSlot.endTime,
      selectedAt: now,
      remindAt,
      holdExpiresAt,
      status: 'ACTIVE',
      reminderClaimedAt: null,
      cancelledAt: null,
      expiredAt: null,
      suppressedAt: null,
      suppressionReason: null,
    },
    $setOnInsert: {
      firstSelectedAt: now,
    },
  }

  let intent = null

  try {
    intent = await BookingIntent.findOneAndUpdate(
      { customerId, status: 'ACTIVE' },
      update,
      { new: true, upsert: true, setDefaultsOnInsert: true },
    )
  } catch (error) {
    // Two rapid slot selections can race on the first insert. The loser can
    // safely update the winner's document.
    if (error?.code === 11000) {
      intent = await BookingIntent.findOneAndUpdate(
        { customerId, status: 'ACTIVE' },
        update,
        { new: true, setDefaultsOnInsert: true },
      )
    } else {
      throw error
    }
  }

  return { intent }
}

// ================================
// clearBookingIntent
// ================================
// Explicitly cancel the selection (booking screen cleared it, or the booking
// succeeded and the client is cleaning up).
const clearBookingIntent = async ({ customerId }) => {
  const intents = await BookingIntent.find({
    customerId,
    status: { $in: ['ACTIVE', 'REMINDED'] },
  }).lean()

  for (const intent of intents) {
    await releaseSlotHold(intent)
  }

  await BookingIntent.updateMany(
    { customerId, status: { $in: ['ACTIVE', 'REMINDED'] } },
    {
      $set: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        reminderClaimedAt: null,
      },
    },
  )

  return intents.length > 0
}

// ================================
// convertBookingIntents
// ================================
// Any successful booking by this customer (same salon or any other salon)
// closes their open intent and releases the held slot.
const convertBookingIntents = async ({ customerId, appointmentId }) => {
  if (!customerId) return 0

  const intents = await BookingIntent.find({
    customerId,
    status: { $in: ['ACTIVE', 'REMINDED'] },
  }).lean()

  for (const intent of intents) {
    await releaseSlotHold(intent)
  }

  const result = await BookingIntent.updateMany(
    { customerId, status: { $in: ['ACTIVE', 'REMINDED'] } },
    {
      $set: {
        status: 'CONVERTED',
        convertedAppointmentId: appointmentId,
        convertedAt: new Date(),
        reminderClaimedAt: null,
      },
    },
  )

  return result.modifiedCount || 0
}

// ================================
// getActiveBookingIntent
// ================================
const getActiveBookingIntent = async ({ customerId }) => {
  return BookingIntent.findOne({
    customerId,
    status: { $in: ['ACTIVE', 'REMINDED'] },
    holdExpiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .lean()
}

const processReminder = async (intent) => {
  try {
    const fresh = await BookingIntent.findById(intent._id).lean()

    if (
      !fresh ||
      fresh.status !== 'ACTIVE' ||
      String(fresh.slotId) !== String(intent.slotId) ||
      new Date(fresh.remindAt) > new Date()
    ) {
      await BookingIntent.updateOne(
        { _id: intent._id, status: 'ACTIVE' },
        { $set: { reminderClaimedAt: null } },
      )
      return 'SKIPPED'
    }

    if (new Date(fresh.holdExpiresAt) <= new Date()) {
      await expireIntent(intent, 'EXPIRED')
      return 'EXPIRED'
    }

    const slot = await Slot.findById(intent.slotId).lean()
    const slotStart = dayjs(`${intent.date} ${intent.startTime}`)

    if (!slot || !slotStart.isAfter(dayjs())) {
      await expireIntent(intent, 'EXPIRED')
      return 'EXPIRED'
    }

    const isHeldForCustomer =
      slot.status === 'RESERVED' &&
      String(slot.reservedBy) === String(intent.customerId)

    if (slot.status !== 'AVAILABLE' && !isHeldForCustomer) {
      await expireIntent(intent, 'SUPPRESSED', 'slot_unavailable')
      return 'SUPPRESSED'
    }

    // The safety net for the requirement: a booking anywhere (any salon)
    // after the intent was created cancels the reminder.
    const alreadyBooked = await Appointment.findOne({
      customerId: intent.customerId,
      createdAt: { $gte: intent.createdAt },
    })
      .select('_id')
      .lean()

    if (alreadyBooked) {
      await expireIntent(intent, 'SUPPRESSED', 'already_booked')
      return 'SUPPRESSED'
    }

    const [customer, salon, branch, services, staff] = await Promise.all([
      User.findById(intent.customerId).select('name email').lean(),
      Salon.findById(intent.salonId).select('name').lean(),
      Branch.findById(intent.branchId).select('name').lean(),
      Service.find({ _id: { $in: intent.serviceIds } })
        .select('name price durationMinutes')
        .lean(),
      User.findById(intent.staffId).select('name').lean(),
    ])

    const primaryService = services[0] || null
    const serviceName =
      services
        .map((service) => service.name)
        .filter(Boolean)
        .join(', ') || 'your service'
    const salonName = salon?.name || 'the salon'
    const branchName = branch?.name || ''
    const staffName = staff?.name || 'Any available specialist'
    const serviceIds = intent.serviceIds.map((id) => String(id))

    const data = {
      type: 'booking.reminder',
      intentId: String(intent._id),
      salonId: String(intent.salonId),
      salonName,
      branchId: String(intent.branchId),
      branchName,
      staffId: String(intent.staffId),
      staffName,
      serviceId: serviceIds[0] || null,
      serviceIds,
      serviceName,
      servicePrice: primaryService?.price ?? null,
      serviceDuration: primaryService?.durationMinutes ?? null,
      services: services.map((service) => ({
        id: String(service._id),
        name: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
      })),
      slotId: String(intent.slotId),
      date: intent.date,
      startTime: intent.startTime,
      endTime: intent.endTime,
    }

    const title = 'Complete your booking'
    const body = `Your ${serviceName} slot at ${salonName} on ${intent.date} at ${intent.startTime} is still waiting. Tap to finish booking.`

    await notifyUser({
      recipientId: intent.customerId,
      type: 'booking.reminder',
      title,
      body,
      data,
      branchId: intent.branchId,
      salonId: intent.salonId,
    })

    await sendPushToUser({
      userId: intent.customerId,
      title,
      body,
      data,
    })

    if (customer?.email) {
      await sendBookingReminderEmail({
        to: customer.email,
        customerName: customer.name,
        salonName,
        branchName,
        serviceName,
        staffName,
        date: intent.date,
        time: intent.startTime,
        price: primaryService?.price
          ? (primaryService.price / 100).toFixed(2)
          : '0',
      })
    }

    await BookingIntent.updateOne(
      { _id: intent._id, status: 'ACTIVE' },
      {
        $set: {
          status: 'REMINDED',
          remindedAt: new Date(),
          reminderClaimedAt: null,
        },
      },
    )

    return 'REMINDED'
  } catch (error) {
    logger.error(
      `Booking reminder failed for intent ${intent._id}: ${error.message}`,
    )
    await BookingIntent.updateOne(
      { _id: intent._id, status: 'ACTIVE' },
      { $set: { reminderClaimedAt: null } },
    )
    return 'ERROR'
  }
}

// ================================
// runBookingReminderSweep
// ================================
// Runs every few minutes from cron. Claims intents atomically so multiple API
// replicas cannot send the same reminder twice.
const runBookingReminderSweep = async () => {
  const now = new Date()

  const staleClaimCutoff = new Date(
    now.getTime() - REMINDER_CLAIM_STALE_MINUTES * 60 * 1000,
  )

  await BookingIntent.updateMany(
    {
      status: 'ACTIVE',
      reminderClaimedAt: { $ne: null, $lt: staleClaimCutoff },
    },
    { $set: { reminderClaimedAt: null } },
  )

  const dueIntents = await BookingIntent.find({
    status: 'ACTIVE',
    remindAt: { $lte: now },
    $or: [
      { reminderClaimedAt: null },
      { reminderClaimedAt: { $exists: false } },
    ],
  })
    .sort({ remindAt: 1 })
    .limit(REMINDER_SWEEP_BATCH_SIZE)
    .lean()

  const stats = {
    processed: dueIntents.length,
    reminded: 0,
    suppressed: 0,
    expired: 0,
    converted: 0,
  }

  for (const candidate of dueIntents) {
    const claimed = await BookingIntent.findOneAndUpdate(
      {
        _id: candidate._id,
        status: 'ACTIVE',
        remindAt: { $lte: now },
        $or: [
          { reminderClaimedAt: null },
          { reminderClaimedAt: { $exists: false } },
        ],
      },
      { $set: { reminderClaimedAt: new Date() } },
      { new: true },
    ).lean()

    if (!claimed) continue

    const outcome = await processReminder(claimed)
    if (outcome === 'REMINDED') stats.reminded += 1
    else if (outcome === 'SUPPRESSED') stats.suppressed += 1
    else if (outcome === 'EXPIRED') stats.expired += 1
    else if (outcome === 'CONVERTED') stats.converted += 1
  }

  // Release holds whose grace period has ended. A reminder that was sent just
  // before the hold expired is still valid for the customer until this runs.
  const expiredHolds = await BookingIntent.find({
    status: { $in: ['ACTIVE', 'REMINDED'] },
    holdExpiresAt: { $lte: now },
  })
    .limit(REMINDER_SWEEP_BATCH_SIZE)
    .lean()

  for (const intent of expiredHolds) {
    if (intent.status === 'ACTIVE' && intent.remindAt > now) continue

    await releaseSlotHold(intent)
    await BookingIntent.updateOne(
      { _id: intent._id, status: intent.status },
      {
        $set: {
          status: 'EXPIRED',
          expiredAt: now,
          reminderClaimedAt: null,
        },
      },
    )
    stats.expired += 1
  }

  return stats
}

module.exports = {
  upsertBookingIntent,
  clearBookingIntent,
  convertBookingIntents,
  getActiveBookingIntent,
  runBookingReminderSweep,
}
