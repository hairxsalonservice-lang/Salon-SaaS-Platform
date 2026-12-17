const cron = require("node-cron");
const { generateSlotsForAllBranches } = require("../utils/autoSlotGenerator");
const logger = require("../utils/logger");

const activeCronJobs = new Set();

async function withCronLock(jobName, ttlMs, fn) {
  if (activeCronJobs.has(jobName)) {
    logger.warn(`Cron skipped (${jobName}): previous run still active in process.`);
    return;
  }
  activeCronJobs.add(jobName);
  let acquiredRedisLock = false;
  let redisClient = null;
  const lockKey = `lock:cron:${jobName}`;
  try {
    try {
      redisClient = require("./redis");
      if (redisClient && redisClient.status === "ready" && typeof redisClient.set === "function") {
        const res = await redisClient.set(lockKey, process.pid.toString(), "PX", ttlMs, "NX");
        if (res !== "OK") {
          logger.info(`Cron skipped (${jobName}): held by another replica.`);
          return;
        }
        acquiredRedisLock = true;
      }
    } catch (_err) {
      // Proceed with in-process guard if Redis is unavailable
    }
    await fn();
  } finally {
    activeCronJobs.delete(jobName);
    if (acquiredRedisLock && redisClient && typeof redisClient.del === "function") {
      await redisClient.del(lockKey).catch(() => {});
    }
  }
}

// ================================
// initCronJobs
// ================================
// call this once at server startup
// registers all scheduled background jobs

const initCronJobs = () => {
  // --------------------------------
  // Slot generation — runs every night at midnight
  // cron format: second minute hour day month weekday
  // "0 0 * * *" = at 00:00 every day
  // --------------------------------
  cron.schedule("0 0 * * *", async () => {
    await withCronLock("slot-generation", 30 * 60 * 1000, async () => {
      logger.info("Cron triggered: nightly slot generation");
      await generateSlotsForAllBranches();
    });
  });

  // --------------------------------
  // Slot cleanup — runs every night at 1AM
  // marks past AVAILABLE slots as COMPLETED
  // keeps the DB clean
  // --------------------------------
  cron.schedule("0 1 * * *", async () => {
    await withCronLock("slot-cleanup", 15 * 60 * 1000, async () => {
      logger.info("Cron triggered: past slot cleanup");
      await cleanupPastSlots();
    });
  });

  // --------------------------------
  // Abandoned booking reminders — runs every 5 minutes
  // Sends the 30-minute reminder for customers who selected a slot but did
  // not book, unless they have booked anything in the meantime.
  // --------------------------------
  cron.schedule("*/5 * * * *", async () => {
    await withCronLock("booking-reminder-sweep", 4 * 60 * 1000, async () => {
      try {
        const {
          runBookingReminderSweep,
        } = require("../services/bookingIntent.service");
        const stats = await runBookingReminderSweep();

        if (stats.reminded || stats.suppressed || stats.expired) {
          logger.info(
            `Booking reminder sweep — reminded: ${stats.reminded}, suppressed: ${stats.suppressed}, expired: ${stats.expired}`,
          );
        }
      } catch (error) {
        logger.error(`Booking reminder sweep failed: ${error.message}`);
      }
    });
  });

  logger.info("Cron jobs initialized");
};

// ================================
// cleanupPastSlots
// ================================
// marks slots from yesterday and before
// that are still AVAILABLE as COMPLETED
// prevents customers from seeing old slots

const cleanupPastSlots = async () => {
  try {
    const Slot = require("../models/slot.model");
    const dayjs = require("dayjs");

    const yesterday = dayjs().subtract(1, "day").format("YYYY-MM-DD");

    const result = await Slot.updateMany(
      {
        date: { $lte: yesterday },
        status: "AVAILABLE",
      },
      { status: "COMPLETED" },
    );

    logger.info(
      `Slot cleanup complete — ${result.modifiedCount} slots marked as COMPLETED`,
    );
  } catch (error) {
    logger.error(`Slot cleanup failed: ${error.message}`);
  }
};

module.exports = { initCronJobs };
