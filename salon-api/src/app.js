// load .env file first before anything else
require("dotenv").config();
const validateEnvSecrets = require("./config/validateEnv");
validateEnvSecrets();

console.log("🚀 Starting Salon API Server...");

const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");

const connectDB = require("./config/database");
const logger = require("./utils/logger");

// ================================
// Initialize Express app
// ================================
const app = express();

// Trust proxy (required when behind tunnel/proxy like localtunnel, ngrok, NGINX, Vercel, Render)
app.set("trust proxy", 1);

// ================================
// Connect to MongoDB & Cron Jobs (Skip in test environment)
// ================================
if (process.env.NODE_ENV !== "test") {
  console.log("📦 Initializing database connection...");
  connectDB();
}

// Register all models
console.log("📦 Registering Mongoose models...");
require("./models/permission.model");
require("./models/role.model");
require("./models/user.model");
require("./models/salon.model");
require("./models/branch.model");
require("./models/service.model");
require("./models/slot.model");
require("./models/appointment.model");
require("./models/bookingIntent.model");
require("./models/staffLeave.model");
require("./models/notification.model");
require("./models/ownerRegistrationRequest.model");
require("./models/attendance.model");
require("./models/uploadedFile.model");
require("./models/Banner");
require("./models/referral.model");
const adminRoutes = require('./routes/admin.routes')
const adminController = require('./controllers/admin.controller')

// Initialize cron jobs
if (process.env.NODE_ENV !== "test") {
  console.log("🕒 Initializing cron jobs...");
  const { initCronJobs } = require("./config/cron");
  initCronJobs();
  console.log("✅ Cron jobs initialized.");
}

// ================================
// Security Middleware
// ================================

// helmet adds security headers to every response
app.use(helmet());

// Configure strict CORS for development, staging, & production
const { isAllowedOrigin } = require("./config/cors");

const corsOptions = {
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }

    const error = new Error(
      `CORS Security Violation: Origin ${origin} is not allowed by CORS policy.`
    );
    error.statusCode = 403;
    return callback(error);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "bypass-tunnel-reminder",
    "ngrok-skip-browser-warning",
    "X-Requested-With",
    // Required by the booking endpoints (POST /appointments, /appointments/staff).
    // Without this the browser's preflight fails and axios reports "Network Error".
    "Idempotency-Key",
    "X-Idempotency-Key",
  ],
  exposedHeaders: ["X-Response-Time"],
  credentials: true,
  // Cache preflight responses so authenticated cross-origin requests don't
  // pay for an OPTIONS round trip on every dashboard load.
  maxAge: 600,
};

app.use(cors(corsOptions));

const { globalApiLimiter, healthLimiter } = require("./middleware/rateLimiter.middleware");
app.use("/api", globalApiLimiter);

// ================================
// Body Parsing Middleware
// ================================
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

// Strip MongoDB operator keys ($...) and dotted keys from request inputs
const MAX_SANITIZE_DEPTH = 20;
const sanitizeMongoInput = (value, depth = 0) => {
  if (depth > MAX_SANITIZE_DEPTH) {
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      sanitizeMongoInput(value[i], depth + 1);
    }
    return value;
  }
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      if (key.startsWith("$") || key.includes(".")) {
        delete value[key];
      } else {
        sanitizeMongoInput(value[key], depth + 1);
      }
    }
  }
  return value;
};

app.use((req, _res, next) => {
  if (req.body) sanitizeMongoInput(req.body);
  if (req.query) sanitizeMongoInput(req.query);
  if (req.params) sanitizeMongoInput(req.params);
  next();
});

// ================================
// Request Logging & Timing & Prometheus Metrics
// ================================
const apiTiming = require("./middleware/apiTiming");
const { metricsMiddleware, metricsHandler } = require("./middleware/metrics.middleware");

app.use(apiTiming);
app.use(metricsMiddleware);

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

// Prometheus scrapeable metrics endpoint
app.get("/metrics", healthLimiter, metricsHandler);

// ================================
// OpenAPI Swagger UI Documentation
// ================================
const setupSwagger = require("./config/swagger");
setupSwagger(app);

// ================================
// Health Check & Diagnostics Route
// ================================
app.get("/health", healthLimiter, async (req, res) => {
  const redisClient = require("./config/redis");
  let redisStatus = "OFFLINE (Fallback Active)";
  let totalKeys = 0;

  // Live MongoDB Diagnostic Ping
  let dbStatus = "DISCONNECTED";
  let dbPingMs = null;
  let isDbHealthy = false;

  try {
    const mongoState = mongoose.connection.readyState;
    if (mongoState === 1) { // 1 = connected
      const dbStart = Date.now();
      await mongoose.connection.db.admin().ping();
      dbPingMs = Date.now() - dbStart;
      dbStatus = "CONNECTED";
      isDbHealthy = true;
    } else {
      const stateNames = { 0: "DISCONNECTED", 2: "CONNECTING", 3: "DISCONNECTING" };
      dbStatus = stateNames[mongoState] || "UNKNOWN";
    }
  } catch (e) {
    dbStatus = `PING_FAILED (${e.message})`;
  }

  try {
    if (redisClient && redisClient.status === "ready") {
      redisStatus = "CONNECTED & ACTIVELY STORING DATA";
      const keys = await redisClient.scan(0, "COUNT", 50);
      totalKeys = (keys[1] || []).length;
    }
  } catch (e) {
    redisStatus = `OFFLINE (${e.message})`;
  }

  const { isConfigured: isR2Configured, bucketName: r2Bucket } = require("./config/r2.config");

  // A present configuration does not mean the credentials still work. Do a
  // real (cached) bucket check so revoked or rotated keys are visible here
  // instead of only surfacing as a 500 on the first upload attempt.
  let r2Status = isR2Configured
    ? "NOT CHECKED"
    : "DEVELOPMENT FALLBACK MODE (Set R2 credentials in .env for production cloud storage)";
  let r2Reachable = false;

  if (isR2Configured) {
    try {
      const StorageService = require("./services/storage.service");
      const r2Health = await StorageService.checkConnectivity();
      const statusLabels = {
        CONNECTED: "CONNECTED (Cloud Storage Ready)",
        UNAUTHORIZED: "UNAUTHORIZED (R2 credentials are invalid or revoked)",
        TIMEOUT: "UNREACHABLE (Storage check timed out)",
        UNREACHABLE: "UNREACHABLE (Check R2 endpoint and bucket name)",
      };
      r2Reachable = r2Health.reachable;
      r2Status = statusLabels[r2Health.status] || r2Health.status;
      if (r2Health.httpStatus) {
        r2Status += ` [HTTP ${r2Health.httpStatus}]`;
      }
    } catch (error) {
      r2Status = `UNREACHABLE (${error.message})`;
    }
  }

  const isHealthy = isDbHealthy;
  const statusCode = isHealthy ? 200 : 503;

  res.status(statusCode).json({
    success: isHealthy,
    message: isHealthy ? "Salon API Health Diagnostics" : "Service Unavailable: Database Ping Failed",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
    databaseDiagnostics: {
      status: dbStatus,
      latencyMs: dbPingMs,
    },
    redisDiagnostics: {
      status: redisStatus,
      keysStored: totalKeys,
    },
    r2Diagnostics: {
      configured: isR2Configured,
      bucket: r2Bucket,
      reachable: r2Reachable,
      status: r2Status,
    },
  });
});

// Public, crawler-readable salon landing pages and verified app-link manifests.
// This is intentionally registered outside /api so share URLs stay stable.
app.use("/share-assets", express.static(path.join(__dirname, "../public"), { maxAge: "1h" }));
app.use(require("./routes/publicShare.routes"));

// ================================
// API Routes
// ================================
app.use("/api/v1/auth", require("./routes/auth.routes"));
app.use("/api/auth", require("./routes/auth.routes"));
app.use('/api/v1/admin', adminRoutes);
app.use("/api/v1/browse", require("./routes/browse.routes"));
app.use("/api/v1/salons", require("./routes/salon.routes"));
app.use("/api/v1/salons/:salonId/branches", require("./routes/branch.routes"));
app.use("/api/v1/branches/:branchId/staff", require("./routes/staff.routes"));
app.use(
  "/api/v1/branches/:branchId/services",
  require("./routes/service.routes"),
);
app.use("/api/v1/branches/:branchId/slots", require("./routes/slot.routes"));
app.use("/api/v1/appointments", require("./routes/appointment.routes"));
app.use("/api/v1/customers", require("./routes/customer.routes"));
app.use("/api/v1/staff", require("./routes/staffSelf.routes"));
app.use("/api/v1/attendance", require("./routes/attendance.routes"));
app.use("/api/v1/notifications", require("./routes/notification.routes"));
app.use("/api/v1/reports", require("./routes/report.routes"));
app.use("/api/v1/location", require("./routes/location.routes"));
app.use("/api/v1/banners", require("./routes/banner.routes"));
app.use("/api/v1/salon-offers", require("./routes/salonOffer.routes"));
app.use("/api/v1/upload", require("./routes/upload.routes"));
app.get('/api/v1/salon-status/:salonId', require('./middleware/authenticate'), adminController.getSalonStatus);

// ================================
// 404 Handler
// ================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ================================
// Global Error Handler
// ================================
app.use((err, req, res, next) => {
  logger.error(`${err.message} — ${req.method} ${req.originalUrl}`);

  // Handle Mongoose CastError (invalid ObjectId format)
  if (err.name === "CastError") {
    err.statusCode = 400;
    err.message = `Invalid ID format for ${err.path || "parameter"}: ${err.value}`;
  }

  // Handle Mongoose ValidationError
  if (err.name === "ValidationError") {
    err.statusCode = 400;
  }

  // Handle MongoDB Duplicate Key Error (E11000)
  if (err.code === 11000 || (err.message && err.message.includes("E11000"))) {
    err.statusCode = 400;
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || "field";
    const value = err.keyValue ? err.keyValue[field] : "";
    if (field === "phone") {
      err.message = value
        ? `The phone number '${value}' is already registered. Please log in instead.`
        : "This phone number is already registered. Please log in instead.";
    } else if (field === "email") {
      err.message = value
        ? `The email '${value}' is already registered. Please log in instead.`
        : "This email is already registered. Please log in instead.";
    } else {
      err.message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists. Please log in or use different details.`;
    }
  }

  const statusCode = err.statusCode || err.status || 500;

  if (statusCode === 503 || err.retryAfter) {
    res.setHeader("Retry-After", String(err.retryAfter || 10));
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : (err.message || "Internal server error"),
    conflictAppointment: err.conflictAppointment || null,
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
});

// ================================
// Start Server with WebSockets
// ================================
const http = require("http");
const { initSocket } = require("./config/socket");

const PORT = process.env.PORT || 6969;
const server = http.createServer(app);
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 65000;

// Initialize Socket.IO
const io = initSocket(server);

if (process.env.NODE_ENV !== "test") {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`🌐 Server listening on 0.0.0.0:${PORT}`);
    logger.info(`Server running in ${process.env.NODE_ENV || 'development'} mode with WebSockets on port ${PORT}`);
  });
}

// Graceful shutdown process listeners
let isShuttingDown = false;
const gracefulShutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n🛑 Received ${signal}. Shutting down gracefully...`);
  const forceTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10000);
  if (typeof forceTimer.unref === "function") forceTimer.unref();

  if (io && typeof io.close === "function") {
    io.close();
  }
  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
  server.close(async () => {
    console.log("🌐 Express server closed.");
    try {
      const redisClient = require("./config/redis");
      if (redisClient && typeof redisClient.quit === "function") {
        await redisClient.quit().catch(() => {});
      }
      await mongoose.connection.close();
      console.log("📦 MongoDB connection closed.");
    } catch (e) {
      console.error("Error closing MongoDB connection:", e);
    }
    clearTimeout(forceTimer);
    process.exit(0);
  });
};

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

module.exports = { app, server };
