// Booking abandonment reminder configuration.
//
// A customer who selects a slot gets that slot held temporarily. If they do
// not complete the booking, the sweep sends one reminder after
// BOOKING_REMINDER_DELAY_MINUTES and keeps the slot held for a short grace
// period so the reminder can still be acted on.

const toPositiveInt = (value, fallback) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const REMINDER_DELAY_MINUTES = toPositiveInt(
  process.env.BOOKING_REMINDER_DELAY_MINUTES,
  30,
);

const REMINDER_HOLD_GRACE_MINUTES = toPositiveInt(
  process.env.BOOKING_REMINDER_HOLD_GRACE_MINUTES,
  15,
);

const SLOT_RESERVATION_TTL_MINUTES =
  REMINDER_DELAY_MINUTES + REMINDER_HOLD_GRACE_MINUTES;

const REMINDER_SWEEP_BATCH_SIZE = toPositiveInt(
  process.env.BOOKING_REMINDER_BATCH_SIZE,
  100,
);

const REMINDER_CLAIM_STALE_MINUTES = toPositiveInt(
  process.env.BOOKING_REMINDER_CLAIM_STALE_MINUTES,
  10,
);

module.exports = {
  REMINDER_DELAY_MINUTES,
  REMINDER_HOLD_GRACE_MINUTES,
  SLOT_RESERVATION_TTL_MINUTES,
  REMINDER_SWEEP_BATCH_SIZE,
  REMINDER_CLAIM_STALE_MINUTES,
};
