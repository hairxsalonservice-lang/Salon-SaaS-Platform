const redis = require("../config/redis");
const logger = require("./logger");

const AUTH_CACHE_PREFIX = "auth:user:";
const AUTH_CACHE_TTL_SECONDS = 300; // 5 minutes

/**
 * Retrieve cached authentication snapshot for a user from Redis.
 * Returns null on cache miss, Redis disabled, or Redis error.
 */
const getCachedAuthUser = async (userId) => {
  if (!redis?.isRedisEnabled || !userId) return null;
  try {
    const raw = await redis.get(`${AUTH_CACHE_PREFIX}${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn(`Auth cache get error for ${userId}: ${err.message}`);
    return null;
  }
};

/**
 * Store minimal user auth snapshot in Redis to avoid per-request DB reads.
 */
const setCachedAuthUser = async (user) => {
  if (!redis?.isRedisEnabled || !user?._id) return;
  try {
    const payload = {
      _id: user._id,
      name: user.name,
      email: user.email,
      salonId: user.salonId || null,
      branchId: user.branchId || null,
      tokenVersion: user.tokenVersion,
      isActive: user.isActive,
      isEmailVerified: user.isEmailVerified,
    };
    await redis.setex(
      `${AUTH_CACHE_PREFIX}${user._id}`,
      AUTH_CACHE_TTL_SECONDS,
      JSON.stringify(payload),
    );
  } catch (err) {
    logger.warn(`Auth cache set error for ${user._id}: ${err.message}`);
  }
};

/**
 * Invalidate cached auth snapshot on logout, password change, role/branch change,
 * or account deactivation so revocation takes effect immediately.
 */
const invalidateAuthUserCache = async (userId) => {
  if (!redis?.isRedisEnabled || !userId) return;
  try {
    await redis.del(`${AUTH_CACHE_PREFIX}${String(userId)}`);
  } catch (err) {
    logger.warn(`Auth cache invalidate error for ${userId}: ${err.message}`);
  }
};

module.exports = {
  getCachedAuthUser,
  setCachedAuthUser,
  invalidateAuthUserCache,
};
