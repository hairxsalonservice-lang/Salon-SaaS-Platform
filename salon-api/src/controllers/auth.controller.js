const jwt = require("jsonwebtoken");
const crypto = require("crypto");

let appleJwksClient;
function getAppleSigningKey(header, callback) {
  if (!appleJwksClient) {
    const jwksClient = require("jwks-rsa");
    appleJwksClient = jwksClient({
      jwksUri: "https://appleid.apple.com/auth/keys",
    });
  }
  appleJwksClient.getSigningKey(header.kid, function (err, key) {
    if (err) {
      return callback(err, null);
    }
    const signingKey = key.publicKey || key.rsaPublicKey;
    callback(null, signingKey);
  });
}
const User = require("../models/user.model");
const Role = require("../models/role.model");
const AppError = require("../utils/AppError");
const { invalidateAuthUserCache } = require("../utils/authCache");
const OwnerRegistrationRequest = require("../models/ownerRegistrationRequest.model");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require("../utils/token");
const bcrypt = require("bcryptjs");
const {
  sendOwnerRegistrationReceivedEmail,
  sendPasswordResetOtpEmail,
  sendEmailVerificationLink,
  sendWelcomeOAuthEmail,
} = require("../services/email.service");
const { validateEmail } = require("../utils/emailValidation");

// ================================
// Helper — build user payload for token
// ================================
const buildUserPayload = async (user) => {
  const role = await Role.findById(user.role).select("name").lean();
  return {
    _id: user._id,
    salonId: user.salonId,
    branchId: user.branchId,
    tokenVersion: user.tokenVersion,
    roleName: role.name,
  };
};

// ================================
// POST /api/v1/auth/register
// ================================
// only registers CUSTOMERS publicly
// staff/manager/owner are created by owner (we build that later)
const register = async (req, res, next) => {
  try {
    const { name, email, phone, password, gender } = req.body;

    // Reject disposable emails & invalid MX records
    const check = await validateEmail(email);
    if (!check.valid) {
      return next(new AppError(check.reason, 400));
    }

    const cleanEmail = email.toLowerCase().trim();

    // check if email already exists
    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return next(new AppError("Email already registered. Please log in instead.", 400));
    }

    // check if phone already exists
    if (phone) {
      const cleanPhone = phone.trim();
      const existingPhone = await User.findOne({ phone: cleanPhone });
      if (existingPhone) {
        return next(
          new AppError(
            "This phone number is already registered. Please log in instead.",
            400
          )
        );
      }
    }

    // get customer role
    const customerRole = await Role.findOne({ name: "customer" });
    if (!customerRole) {
      return next(
        new AppError("Customer role not found. Please run seeder.", 500),
      );
    }

    // create user — password gets hashed by pre-save hook
    const user = await User.create({
      name,
      email: cleanEmail,
      phone,
      password,
      gender: gender ? gender.toLowerCase().trim() : undefined,
      role: customerRole._id,
      isEmailVerified: false,
    });

    // Generate JWT verification token (expires in 1 hour)
    const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET || process.env.JWT_ACCESS_SECRET;
    const verificationToken = jwt.sign(
      { userId: user._id, email: user.email },
      verificationSecret,
      { expiresIn: "1h" }
    );

    // Send confirmation link email asynchronously
    sendEmailVerificationLink({
      to: user.email,
      userName: user.name,
      token: verificationToken,
    }).catch((err) => console.error("Error sending verification link email:", err));

    // build tokens
    const payload = await buildUserPayload(user);
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // save hashed refresh token to DB
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLoginAt = new Date();
    await user.save();

    res.status(201).json({
      success: true,
      message: "Registration successful. Please check your email to verify your account.",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: "customer",
          isEmailVerified: false,
          email_verified: false,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};
const Salon = require("../models/salon.model");

// ================================
// POST /api/v1/auth/register-owner
// ================================
// Public self-registration for salon owners from the landing page.
// Does NOT create an account immediately — it creates a PENDING request
// that a superadmin reviews in the admin panel. Once APPROVED the owner
// can log in to the salon panel with the credentials they submitted.
const registerOwner = async (req, res, next) => {
  try {
    const { ownerName, ownerEmail, ownerPhone, salonName, salonDescription, password } = req.body;

    const email = ownerEmail.toLowerCase();

    // an existing platform user (any role) already owns this email
    const existing = await User.findOne({ email });
    if (existing) {
      return next(new AppError("Email already registered", 400));
    }

    // an identical request is already waiting for review
    const pending = await OwnerRegistrationRequest.findOne({
      ownerEmail: email,
      status: "PENDING",
    });
    if (pending) {
      return next(
        new AppError("You already have a pending request. Our team will review it shortly.", 400),
      );
    }

    // an earlier request was approved for this email
    const approved = await OwnerRegistrationRequest.findOne({
      ownerEmail: email,
      status: "APPROVED",
    });
    if (approved) {
      return next(new AppError("This email is already registered as a salon owner. Please log in.", 400));
    }

    const request = await OwnerRegistrationRequest.create({
      ownerName,
      ownerEmail: email,
      ownerPhone,
      salonName,
      salonDescription,
      password,
      status: "PENDING",
    });

    // Send thank-you & pending approval email asynchronously
    sendOwnerRegistrationReceivedEmail({
      to: email,
      ownerName: request.ownerName,
      salonName: request.salonName,
    }).catch((err) => console.error("Error sending owner registration email:", err));

    res.status(201).json({
      success: true,
      message: "Registration submitted. Our team will review and activate your salon account shortly.",
      data: {
        request: {
          _id: request._id,
          ownerName: request.ownerName,
          ownerEmail: request.ownerEmail,
          salonName: request.salonName,
          status: request.status,
          createdAt: request.createdAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/login
// ================================
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // find user — select password explicitly since select:false
    const user = await User.findOne({ email })
      .select("+password +refreshToken")
      .populate("role", "name");

    if (!user) {
      await bcrypt.compare(
        String(password || ""),
        "$2a$10$CwTycUXWue0Thq9StjUM0uJ8lR8K4q8M8h3T7N5lM5xV2t9N9N9N9"
      );
      return next(new AppError("Invalid email or password", 401));
    }

    if (!user.isActive) {
      return next(new AppError("Your account has been deactivated", 401));
    }

    // compare password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return next(new AppError("Invalid email or password", 401));
    }

    // build tokens
    const payload = {
      _id: user._id,
      salonId: user.salonId,
      branchId: user.branchId,
      tokenVersion: user.tokenVersion,
      roleName: user.role.name,
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // save hashed refresh token
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLoginAt = new Date();
    await user.save();

    // Fetch salon data if user belongs to one
    let salon = null;
    if (user.salonId) {
      salon = await Salon.findById(user.salonId)
        .select("_id name description logo coverImage images isActive")
        .lean();
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role.name,
          salonId: user.salonId,
          branchId: user.branchId,
          referralCode: user.referralCode || null,
          isEmailVerified: user.isEmailVerified !== false,
          email_verified: user.isEmailVerified !== false,
        },
        salon,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/refresh
// ================================
// when access token expires, frontend sends refresh token
// we verify it and issue a new access token
const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    // verify the refresh token signature
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch (err) {
      return next(new AppError("Invalid or expired refresh token", 401));
    }

    // find user and check stored refresh token
    const user = await User.findById(decoded.userId)
      .select("+refreshToken")
      .populate("role", "name");

    if (!user || !user.refreshToken) {
      return next(
        new AppError("Refresh token not found. Please log in again.", 401),
      );
    }

    if (!user.isActive) {
      return next(new AppError("Your account has been deactivated", 401));
    }

    // compare the incoming token against stored hash
    const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!isValid) {
      return next(
        new AppError("Refresh token mismatch. Please log in again.", 401),
      );
    }

    // check tokenVersion
    if (user.tokenVersion !== decoded.tokenVersion) {
      return next(new AppError("Session expired. Please log in again.", 401));
    }

    // issue new access token
    const payload = {
      _id: user._id,
      salonId: user.salonId,
      branchId: user.branchId,
      tokenVersion: user.tokenVersion,
      roleName: user.role.name,
    };

    const newAccessToken = generateAccessToken(payload);

    res.status(200).json({
      success: true,
      message: "Token refreshed",
      data: {
        accessToken: newAccessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/logout
// ================================
// clears the refresh token from DB
// frontend should delete the access token from memory
const logout = async (req, res, next) => {
  try {
    // req.user is set by authenticate middleware.
    // Clearing the refresh token stops renewal, and bumping tokenVersion
    // immediately invalidates the access token that was used for this call.
    await User.findByIdAndUpdate(req.user.userId, {
      refreshToken: null,
      $inc: { tokenVersion: 1 },
    });
    await invalidateAuthUserCache(req.user.userId);

    res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// GET /api/v1/auth/me
// ================================
// returns current logged-in user's profile
const me = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId)
      .populate("role", "name")
      .populate("salonId", "name description logo coverImage images isActive")
      .populate("branchId", "name address")
      .lean();

    if (!user) {
      return next(new AppError("User not found", 404));
    }

res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role.name,
          salon: user.salonId,
          branch: user.branchId,
          referralCode: user.referralCode || null,
          referralCount: user.referralCount || 0,
          isEmailVerified: user.isEmailVerified !== false,
          lastLoginAt: user.lastLoginAt,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/auth/me
// Update the logged-in user's own profile (name / phone / gender)
const updateMe = async (req, res, next) => {
  try {
    const { name, phone, gender } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        return next(new AppError("Name must be at least 2 characters", 400));
      }
      updates.name = trimmed;
    }

    if (phone !== undefined) {
      const trimmed = String(phone).trim();
      if (trimmed === "") {
        return next(new AppError("Phone number cannot be empty", 400));
      }
      updates.phone = trimmed;
    }

    if (gender !== undefined) {
      const normalized = String(gender).trim().toLowerCase();
      if (!["male", "female", "other"].includes(normalized)) {
        return next(new AppError("Gender must be male, female, or other", 400));
      }
      updates.gender = normalized;
    }

    if (Object.keys(updates).length === 0) {
      return next(new AppError("Nothing to update", 400));
    }

    const updatedUser = await User.findByIdAndUpdate(req.user.userId, updates, {
      new: true,
      runValidators: true,
    })
      .select("name email phone gender")
      .lean();

    if (!updatedUser) {
      return next(new AppError("User not found", 404));
    }

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: updatedUser._id,
          name: updatedUser.name,
          email: updatedUser.email,
          phone: updatedUser.phone,
          gender: updatedUser.gender,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const { OAuth2Client } = require("google-auth-library");
const googleClient = new OAuth2Client();
const googleClientIds = (
  process.env.GOOGLE_CLIENT_IDS ||
  [
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    "28934218761-ra05pqc1gar8qqm9gfdn09odo02fi7ls.apps.googleusercontent.com",
    "28934218761-7uq3vob89c3i684f2ef2fa7ddukp8nhj.apps.googleusercontent.com",
    "23232568516-arksroglu4uhc0ogqm94uh3e6cbln9lv.apps.googleusercontent.com",
    "23232568516-744mk3m6va3up35md674td07vdqseqnh.apps.googleusercontent.com",
  ]
    .filter(Boolean)
    .join(",")
)
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);

// ================================
// POST /api/v1/auth/google
// ================================
const googleLogin = async (req, res, next) => {
  try {
    const { idToken } = req.body;

    let email = null;
    let name = null;
    let googleId = null;
    let picture = null;

    if (!idToken) return next(new AppError("Google ID token required", 400));
    if (!googleClientIds.length) {
      return next(new AppError("Google sign-in is not configured on the server", 503));
    }

    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: googleClientIds,
      });
      const payload = ticket.getPayload();
      if (!payload?.email || payload.email_verified !== true) {
        return next(new AppError("Google email could not be verified", 401));
      }
      email = payload.email;
      name = payload.name;
      googleId = payload.sub;
      picture = payload.picture;
    } catch {
      return next(new AppError("Invalid Google ID Token", 401));
    }

    if (!email) {
      return next(new AppError("Could not extract email from Google account", 400));
    }

    const targetRole = await Role.findOne({ name: "customer" });
    if (!targetRole) {
      return next(new AppError("Customer role not found. Please run database seeder.", 500));
    }

    let isNewUser = false;
    let user = await User.findOne({ email }).populate("role", "name");

    if (!user) {
      isNewUser = true;
      try {
        user = await User.create({
          name: name || email.split("@")[0],
          email: email.toLowerCase(),
          googleId,
          avatar: picture || null,
          role: targetRole._id,
          isEmailVerified: true,
        });

        // Send Welcome email asynchronously for new Google Sign-In registration
        sendWelcomeOAuthEmail({
          to: user.email,
          userName: user.name,
          provider: "Google",
        }).catch((err) => console.error("Error sending Google welcome email:", err));
      } catch (createErr) {
        if (createErr.code === 11000) {
          user = await User.findOne({ email: email.toLowerCase() }).populate(
            "role",
            "name",
          );
          if (!user) throw createErr;
        } else {
          throw createErr;
        }
      }
      user = await User.findById(user._id).populate("role", "name");
    } else {
      if (!user.isActive) {
        return next(new AppError("Your account has been deactivated", 401));
      }
      if (!user.googleId) user.googleId = googleId;
      if (picture && !user.avatar) user.avatar = picture;
    }

    const payload = {
      _id: user._id,
      salonId: user.salonId,
      branchId: user.branchId,
      tokenVersion: user.tokenVersion,
      roleName: user.role?.name || "customer",
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLoginAt = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: "Google login successful",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role?.name || "customer",
          avatar: user.avatar,
          salonId: user.salonId,
          branchId: user.branchId,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/apple
// ================================
const appleLogin = async (req, res, next) => {
  try {
    const { identityToken, fullName } = req.body;

    if (!identityToken) {
      return next(new AppError("Apple identityToken is required", 400));
    }

    // Fail closed if the audience is not configured. Without this check a
    // token issued for any other Apple client would be accepted.
    const appleAudiences = (process.env.APPLE_CLIENT_ID || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    if (appleAudiences.length === 0) {
      return next(
        new AppError("Apple sign-in is not configured. Please contact support.", 503),
      );
    }

    let decoded;
    try {
      decoded = await new Promise((resolve, reject) => {
        const verifyOptions = {
          algorithms: ["RS256"],
          issuer: "https://appleid.apple.com",
          audience: appleAudiences.length === 1 ? appleAudiences[0] : appleAudiences,
        };
        jwt.verify(
          identityToken,
          getAppleSigningKey,
          verifyOptions,
          (err, decodedToken) => {
            if (err) return reject(err);
            resolve(decodedToken);
          }
        );
      });
    } catch (err) {
      return next(new AppError("Invalid Apple identity token: " + err.message, 400));
    }

    // Identity MUST come from the verified token, never from request-body
    // fields. Those fields can be set by the caller and were previously used
    // to select an arbitrary account.
    const appleId = decoded.sub;
    if (!appleId) {
      return next(new AppError("Apple identity token is missing a subject", 400));
    }

    const verifiedEmail = decoded.email
      ? String(decoded.email).trim().toLowerCase()
      : null;

    if (
      verifiedEmail &&
      (decoded.email_verified === false || decoded.email_verified === "false")
    ) {
      return next(new AppError("Apple account email is not verified", 401));
    }

    let name = "Apple User";
    if (fullName) {
      const parts = [fullName.givenName, fullName.familyName].filter(Boolean);
      if (parts.length > 0) {
        name = parts.join(" ").trim().slice(0, 50);
      }
    }
    if (!name) name = "Apple User";

    const targetRole = await Role.findOne({ name: "customer" });
    if (!targetRole) {
      return next(new AppError("Customer role not found. Please run database seeder.", 500));
    }

    // Match the stable Apple subject first. Only fall back to the verified
    // email from the token, and never take over an account that is already
    // linked to a different Apple subject.
    let user = await User.findOne({ appleId }).populate("role", "name");

    if (!user && verifiedEmail) {
      user = await User.findOne({ email: verifiedEmail }).populate("role", "name");

      if (user?.appleId && user.appleId !== appleId) {
        return next(
          new AppError("This email is already linked to a different Apple account", 409),
        );
      }
    }

    if (!user) {
      if (!verifiedEmail) {
        return next(
          new AppError("Apple did not provide an email for this account", 400),
        );
      }

      user = await User.create({
        name,
        email: verifiedEmail,
        appleId,
        role: targetRole._id,
        isEmailVerified: true,
      });

      // Send Welcome email asynchronously for Apple Sign-In
      sendWelcomeOAuthEmail({
        to: user.email,
        userName: user.name,
        provider: "Apple",
      }).catch((err) => console.error("Error sending Apple welcome email:", err));

      user = await User.findById(user._id).populate("role", "name");
    } else {
      if (!user.isActive) {
        return next(new AppError("Your account has been deactivated", 401));
      }
      if (!user.appleId) {
        user.appleId = appleId;
      }
      if (
        verifiedEmail &&
        user.email === verifiedEmail &&
        !user.isEmailVerified
      ) {
        user.isEmailVerified = true;
      }
    }

    const payload = {
      _id: user._id,
      salonId: user.salonId,
      branchId: user.branchId,
      tokenVersion: user.tokenVersion,
      roleName: user.role?.name || "customer",
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLoginAt = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: "Apple login successful",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role?.name || "customer",
          avatar: user.avatar,
          salonId: user.salonId,
          branchId: user.branchId,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/forgot-password
// ================================
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== "string") return next(new AppError("Email is required", 400));

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If an account with that email exists, a verification code has been sent.",
      });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    user.resetPasswordOtp = await bcrypt.hash(otp, 10);
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
    user.resetPasswordAttempts = 0;
    await user.save();

    sendPasswordResetOtpEmail({
      to: user.email,
      userName: user.name,
      otp,
    }).catch((err) => console.error("Error sending reset OTP email:", err));

    res.status(200).json({
      success: true,
      message: "If an account with that email exists, a verification code has been sent.",
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/reset-password
// ================================
// Same strength rules as registration (validators/auth.validator.js); reset and change used to accept anything
function getPasswordProblem(password) {
  const pw = String(password || "");
  if (pw.length < 8) return "Password must be at least 8 characters";
  if (!/[A-Z]/.test(pw)) return "Password must contain an uppercase letter";
  if (!/[0-9]/.test(pw)) return "Password must contain a number";
  if (!/[!@#$%^&*]/.test(pw)) return "Password must contain a special character";
  return null;
}

const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;
    if (
      typeof email !== "string" ||
      typeof otp !== "string" ||
      typeof newPassword !== "string" ||
      !email.trim() ||
      !/^\d{6}$/.test(otp.trim())
    ) {
      return next(new AppError("Valid email, 6-digit OTP code, and new password are required", 400));
    }
    const resetPasswordProblem = getPasswordProblem(newPassword);
    if (resetPasswordProblem) {
      return next(new AppError(resetPasswordProblem, 400));
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(
      "+password +resetPasswordOtp +resetPasswordExpires +resetPasswordAttempts"
    );

    if (!user || !user.resetPasswordOtp || !user.resetPasswordExpires) {
      return next(new AppError("Invalid or expired password reset request", 400));
    }

    if (user.resetPasswordExpires < new Date()) {
      user.resetPasswordOtp = null;
      user.resetPasswordExpires = null;
      user.resetPasswordAttempts = 0;
      await user.save();
      return next(new AppError("Verification code has expired. Please request a new code.", 400));
    }

    if ((user.resetPasswordAttempts || 0) >= 5) {
      user.resetPasswordOtp = null;
      user.resetPasswordExpires = null;
      user.resetPasswordAttempts = 0;
      await user.save();
      return next(new AppError("Too many failed attempts. Please request a new verification code.", 429));
    }

    const isValidOtp = await bcrypt.compare(otp.trim(), user.resetPasswordOtp);
    if (!isValidOtp) {
      const nextAttempts = (user.resetPasswordAttempts || 0) + 1;
      if (nextAttempts >= 5) {
        user.resetPasswordOtp = null;
        user.resetPasswordExpires = null;
        user.resetPasswordAttempts = 0;
        await user.save();
        return next(new AppError("Too many failed attempts. Please request a new verification code.", 429));
      }
      user.resetPasswordAttempts = nextAttempts;
      await user.save();
      return next(new AppError("Invalid 6-digit verification code", 400));
    }

    user.password = newPassword;
    user.resetPasswordOtp = null;
    user.resetPasswordExpires = null;
    user.resetPasswordAttempts = 0;
    user.refreshToken = null;
    user.tokenVersion += 1;
    await user.save();
    await invalidateAuthUserCache(user._id);

    res.status(200).json({
      success: true,
      message: "Password reset successful. Please log in with your new password.",
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// POST /api/v1/auth/change-password
// ================================
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return next(new AppError("Current and new passwords are required", 400));
    }
    const changePasswordProblem = getPasswordProblem(newPassword);
    if (changePasswordProblem) {
      return next(new AppError(changePasswordProblem, 400));
    }

    const userId = req.user.userId || req.user._id;
    const user = await User.findById(userId).select("+password");
    if (!user || !user.password) {
      return next(new AppError("User password not found or signed in via Google", 400));
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return next(new AppError("Incorrect current password", 400));
    }

    user.password = newPassword;
    user.refreshToken = null;
    user.tokenVersion += 1;
    await user.save();
    await invalidateAuthUserCache(user._id);

    res.status(200).json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// DELETE /api/v1/auth/delete-account
// ================================
const deleteAccount = async (req, res, next) => {
  try {
    const userId = req.user.userId || req.user._id;
    const user = await User.findById(userId);
    if (!user) {
      return next(new AppError("User not found", 404));
    }

    user.isActive = false;
    user.email = `deleted_${userId}_${Date.now()}@anonymized.local`;
    user.phone = null;
    user.googleId = null;
    user.appleId = null;
    user.pushTokens = [];
    user.refreshToken = null;
    user.tokenVersion += 1;
    await user.save();
    await invalidateAuthUserCache(user._id);

    res.status(200).json({
      success: true,
      message: "Account deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// GET /api/v1/auth/verify-email
// ================================
const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.query;
    if (!token) {
      return next(new AppError("Missing verification token", 400));
    }

    const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET || process.env.JWT_ACCESS_SECRET;

    let payload;
    try {
      payload = jwt.verify(token, verificationSecret);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return next(new AppError("Verification link expired. Please request a new link.", 400));
      }
      return next(new AppError("Invalid verification link", 400));
    }

    const user = await User.findById(payload.userId);
    if (!user) {
      return next(new AppError("User account not found", 404));
    }

    if (user.email.toLowerCase() !== payload.email.toLowerCase()) {
      return next(new AppError("Token does not match account email", 400));
    }

    if (user.isEmailVerified) {
      return res.status(200).json({
        success: true,
        message: "Email is already verified.",
        data: { isEmailVerified: true, email_verified: true },
      });
    }

    user.isEmailVerified = true;
    await user.save();

    // Send Welcome Email upon successful email verification
    sendWelcomeOAuthEmail({
      to: user.email,
      userName: user.name,
      provider: "Email",
    }).catch((err) => console.error("Error sending post-verification welcome email:", err));

    res.status(200).json({
      success: true,
      message: "Email verified successfully.",
      data: { isEmailVerified: true, email_verified: true },
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// GET /api/v1/auth/verify-email-landing (Web Page Option A)
// ================================
const verifyEmailLanding = async (req, res) => {
  const { token } = req.query;
  const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET || process.env.JWT_ACCESS_SECRET;

  let success = false;
  let title = "Verification Failed";
  let message = "Invalid or expired verification link.";

  if (token) {
    try {
      const payload = jwt.verify(token, verificationSecret);
      const user = await User.findById(payload.userId);
      if (user && user.email.toLowerCase() === payload.email.toLowerCase()) {
        const wasVerified = user.isEmailVerified;
        user.isEmailVerified = true;
        await user.save();

        if (!wasVerified) {
          sendWelcomeOAuthEmail({
            to: user.email,
            userName: user.name,
            provider: "Email",
          }).catch((err) => console.error("Error sending post-verification welcome email:", err));
        }

        success = true;
        title = "Email Confirmed!";
        message = "Your HairX account is active. Tap the button below to return to the app.";
      }
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        message = "This confirmation link has expired (valid for 1 hour). Please request a new link inside the app.";
      }
    }
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safeToken = token ? encodeURIComponent(token) : '';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HairX — Email Verification</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0D0D0D; color: #F4F4F2; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #1C1C1E; border: 1px solid #2A2A2C; border-radius: 24px; padding: 40px 32px; max-width: 440px; width: 100%; text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.6); }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 24px; font-weight: 700; margin: 0 0 12px 0; color: #FFFFFF; }
    p { font-size: 15px; color: #A0A09C; line-height: 1.6; margin: 0 0 28px 0; }
    .btn { display: inline-block; background: linear-gradient(135deg, #D49B45 0%, #C48B36 100%); color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 15px; padding: 14px 28px; border-radius: 14px; box-shadow: 0 8px 16px rgba(196,139,54,0.3); }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${success ? "✨" : "❌"}</div>
    <h1>${esc(title)}</h1>
    <p>${esc(message)}</p>
    ${success ? `<a href="stcut://verify-email?token=${safeToken}" class="btn">Open HairX App</a>` : `<p style="color:#D49B45; font-weight:600;">Return to HairX app to request a new link.</p>`}
  </div>
</body>
</html>
  `;

  res.setHeader("Content-Type", "text/html");
  res.send(html);
};

// ================================
// POST /api/v1/auth/resend-verification
// ================================
const resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== "string") return next(new AppError("Email is required", 400));

    const genericResponse = {
      success: true,
      message: "If an unverified account with that email exists, a verification link has been sent.",
    };

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || user.isEmailVerified) {
      return res.status(200).json(genericResponse);
    }

    const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET || process.env.JWT_ACCESS_SECRET;
    const verificationToken = jwt.sign(
      { userId: user._id, email: user.email },
      verificationSecret,
      { expiresIn: "1h" }
    );

    await sendEmailVerificationLink({
      to: user.email,
      userName: user.name,
      token: verificationToken,
    });

    res.status(200).json(genericResponse);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  registerOwner,
  login,
  googleLogin,
  appleLogin,
  refresh,
  logout,
  me,
  updateMe,
  forgotPassword,
  resetPassword,
  changePassword,
  deleteAccount,
  verifyEmail,
  verifyEmailLanding,
  resendVerification,
};
