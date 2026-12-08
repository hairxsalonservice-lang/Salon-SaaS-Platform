const mongoose = require("mongoose");
const publicIdPlugin = require("../plugins/publicIdPlugin");
const { PUBLIC_ID_PREFIXES } = require("../utils/publicId");
const { generateOwnerCode } = require("../utils/entityCodes");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [50, "Name cannot exceed 50 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        "Please provide a valid email",
      ],
    },

    phone: {
      type: String,
      required: false,
      trim: true,
    },

    password: {
      type: String,
      required: false,
      default: null,
      minlength: [8, "Password must be at least 8 characters"],
      select: false, // never return password in queries by default
    },

    googleId: {
      type: String,
      default: null,
      index: true,
    },

    appleId: {
      type: String,
      default: null,
      index: true,
    },

    // reference to Role document
    role: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Role",
      required: [true, "Role is required"],
    },

    // ================================
    // Scope fields — who belongs where
    // ================================

    // owner + manager + staff → which salon org they belong to
    // customer → null (they book at any branch)
    salonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Salon",
      default: null,
    },

    // manager + staff → which single branch they belong to
    // owner + customer → null
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },

    // ================================
    // Token security
    // ================================

    // increment this to invalidate all existing tokens for this user
    // e.g. when password changes, role changes, branch reassignment
    tokenVersion: {
      type: Number,
      default: 0,
    },

    // store refresh token hash in DB so we can revoke it
    refreshToken: {
      type: String,
      default: null,
      select: false, // never return in queries
    },

    // 6-digit OTP code for password reset
    resetPasswordOtp: {
      type: String,
      default: null,
      select: false,
    },

    // Expiry timestamp for password reset OTP (15 minutes)
    resetPasswordExpires: {
      type: Date,
      default: null,
      select: false,
    },

    // Failed OTP verification attempts for password reset lockout
    resetPasswordAttempts: {
      type: Number,
      default: 0,
      select: false,
    },

    // ================================
    // Profile
    // ================================
    avatar: {
      type: String,
      default: null,
    },

    gender: {
      type: String,
      enum: ["male", "female", "other"],
      default: "male",
      lowercase: true,
      trim: true,
    },

    // extra permissions assigned to this specific user
    // overrides and extends their role permissions
    // e.g. give one manager "report:read" without giving all managers that permission
    extraPermissions: [
      {
        type: String,
        trim: true,
        lowercase: true,
        // format: "resource:action" e.g. "report:read"
      },
    ],

    // Expo push tokens registered per device (ExponentPushToken[...])
    // used to send remote push notifications to this user's device(s)
    pushTokens: [
      {
        type: String,
        trim: true,
        default: null,
      },
    ],

    // Bookmarked favorite salons for 1-tap quick booking
    favoriteSalons: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Salon",
      },
    ],

    // permissions explicitly denied for this user
    // even if their role has it — these are blocked
    // e.g. deny "staff:delete" for a specific manager
    deniedPermissions: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],

    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
    },

    referredBy: {
      type: String,
      default: null,
      uppercase: true,
      trim: true,
    },

    referralCount: {
      type: Number,
      default: 0,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // track last login for analytics
    lastLoginAt: {
      type: Date,
      default: null,
    },

    // Unique random alphanumeric code assigned to salon owners (e.g. HX-7K9M)
    ownerCode: {
      type: String,
      trim: true,
      uppercase: true,
    },
  },
  {
    timestamps: true,
  },
);

// ================================
// Indexes for performance
// ================================
// email already has unique:true above so no need to re-index it
// we query staff/managers by their branch often
userSchema.index({ branchId: 1 });
userSchema.index({ branchId: 1, isActive: 1 });
// we query all users under a salon often
userSchema.index({ salonId: 1 });
// sparse unique index allows multiple users with no phone number (e.g. Google OAuth)
userSchema.index({ phone: 1 }, { unique: true, sparse: true });
userSchema.index({ ownerCode: 1 }, { unique: true, sparse: true });

// ================================
// Hash password before saving
// ================================
// "pre save hook" — runs automatically before every .save()
// we use next-less async style which works correctly in mongoose v8+
userSchema.pre("save", async function () {
  if (!this.ownerCode && this.role) {
    const Role = mongoose.models.Role;
    if (Role) {
      const roleDoc = await Role.findById(this.role).select("name").lean();
      if (roleDoc && String(roleDoc.name).toLowerCase() === "owner") {
        this.ownerCode = await generateOwnerCode(this.constructor);
      }
    }
  }

  if (!this.referralCode && this.isNew) {
    const name = (this.name || "USER").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "USER";
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    this.referralCode = `${name}${rand}`;
  }

  if (!this.password || !this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

// ================================
// Instance method — compare passwords
// ================================
// called as: user.comparePassword(candidatePassword)
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// ================================
// Instance method — increment token version
// ================================
// called when we want to invalidate all existing JWTs for this user
userSchema.methods.invalidateTokens = async function () {
  this.tokenVersion += 1;
  await this.save();
};

userSchema.plugin(publicIdPlugin, { prefix: PUBLIC_ID_PREFIXES.user });

module.exports = mongoose.model("User", userSchema);
