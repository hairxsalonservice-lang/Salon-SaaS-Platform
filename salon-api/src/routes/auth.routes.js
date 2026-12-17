const router = require('express').Router()
const {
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
} = require('../controllers/auth.controller')

const authenticate = require('../middleware/authenticate')
const validate = require('../middleware/validate')
const {
  registerValidator,
  ownerRegisterValidator,
  loginValidator,
  refreshValidator,
  appleLoginValidator
} = require('../validators/auth.validator')

const { authLimiter, emailAuthLimiter } = require('../middleware/rateLimiter.middleware')

// public routes — no token needed
router.post('/register', authLimiter, registerValidator, validate, register)
router.post('/register-owner', authLimiter, ownerRegisterValidator, validate, registerOwner)
router.post('/login', authLimiter, emailAuthLimiter, loginValidator, validate, login)
router.post('/google', authLimiter, googleLogin)
router.post('/apple', authLimiter, appleLoginValidator, validate, appleLogin)
router.post('/refresh', authLimiter, refreshValidator, validate, refresh)
const { body } = require('express-validator')
const resetPasswordValidator = [
  body('email').isString().trim().isEmail().withMessage('Valid email is required'),
  body('otp').isString().trim().matches(/^\d{6}$/).withMessage('6-digit OTP is required'),
  body('newPassword').isString().notEmpty().withMessage('New password is required'),
]

router.post('/forgot-password', authLimiter, emailAuthLimiter, forgotPassword)
router.post('/reset-password', authLimiter, emailAuthLimiter, resetPasswordValidator, validate, resetPassword)
router.get('/verify-email', authLimiter, verifyEmail)
router.get('/verify-email-landing', authLimiter, verifyEmailLanding)
router.post('/resend-verification', authLimiter, emailAuthLimiter, resendVerification)

// protected routes — token required
router.post('/logout', authenticate, logout)
router.get('/me', authenticate, me)
router.patch('/me', authenticate, updateMe)
router.post('/change-password', authenticate, changePassword)
router.delete('/delete-account', authenticate, deleteAccount)

module.exports = router