const nodemailer = require('nodemailer')
const SibApiV3Sdk = require('sib-api-v3-sdk')
const brevo = require('@getbrevo/brevo')
const { Queue, Worker } = require('bullmq')
const logger = require('../utils/logger')

// Parses "Name <email@domain.com>" or a plain "email@domain.com" string
const parseFromString = (fromStr) => {
  const match = /^"?([^"<]*)"?\s*<(.+)>$/.exec(fromStr || '')
  if (match) {
    return { name: match[1].trim() || 'HairX', email: match[2].trim() }
  }
  return { name: process.env.MAIL_FROM_NAME || 'HairX', email: fromStr || process.env.MAIL_FROM || 'stcut8454@gmail.com' }
}

// Secondary fallback: SMTP relay (e.g. Gmail SMTP or custom relay)
const createSmtpTransporter = () => {
  const host = process.env.SMTP_HOST || (process.env.GMAIL_USER ? 'smtp.gmail.com' : undefined)
  const port = process.env.SMTP_PORT || (process.env.GMAIL_USER ? 465 : 587)
  const user = process.env.SMTP_USER || process.env.GMAIL_USER
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port: Number(port),
      secure: Number(port) === 465,
      auth: { user, pass },
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
  }
  return null
}

// Initialize Transporter — uses ZeptoMail HTTP API if ZEPTOMAIL_TOKEN exists, else Brevo HTTP API, else SMTP / Mock
const createTransporter = () => {
  const zeptoToken = (process.env.ZEPTOMAIL_TOKEN || process.env.ZEPTOMAIL_API_KEY || '').trim()
  const zeptoUrl = (process.env.ZEPTOMAIL_URL || 'https://api.zeptomail.in/v1.1/email').trim()
  const brevoApiKey = process.env.BREVO_API_KEY
  const smtpTransporter = createSmtpTransporter()

  if (zeptoToken) {
    return {
      sendMail: async (mailOptions) => {
        const sender = parseFromString(mailOptions.from)
        const recipientList = Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to]
        const authHeader = zeptoToken.startsWith('Zoho-enczapikey ')
          ? zeptoToken
          : `Zoho-enczapikey ${zeptoToken}`

        try {
          const response = await fetch(zeptoUrl, {
            method: 'POST',
            signal: AbortSignal.timeout(10000),
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: authHeader,
            },
            body: JSON.stringify({
              from: { address: sender.email, name: sender.name },
              to: recipientList.map((email) => ({ email_address: { address: email } })),
              subject: mailOptions.subject,
              htmlbody: mailOptions.html,
              ...(mailOptions.text ? { textbody: mailOptions.text } : {}),
            }),
          })

          const data = await response.json().catch(() => ({}))
          if (!response.ok) {
            const errDetail =
              data?.error?.details?.[0]?.message ||
              data?.error?.message ||
              data?.message ||
              `HTTP ${response.status}`
            throw new Error(errDetail)
          }

          const messageId = data?.request_id || data?.data?.[0]?.message_id || `zeptomail-${Date.now()}`
          console.log(`✅ [ZEPTOMAIL DISPATCH SUCCESS] MessageId: ${messageId} to ${mailOptions.to}`)
          return { messageId }
        } catch (apiError) {
          const errMsg = apiError?.message || String(apiError)
          console.error(`❌ [ZEPTOMAIL API ERROR] Failed to send to ${mailOptions.to}:`, errMsg)

          if (smtpTransporter) {
            console.log(`🔄 [EMAIL FALLBACK] Falling back to secondary SMTP for ${mailOptions.to}...`)
            return await smtpTransporter.sendMail(mailOptions)
          }

          throw new Error(`ZeptoMail Dispatch Failed: ${errMsg}`)
        }
      },
    }
  }

  if (brevoApiKey) {
    return {
      sendMail: async (mailOptions) => {
        const sender = parseFromString(mailOptions.from)
        const recipients = Array.isArray(mailOptions.to)
          ? mailOptions.to.map((email) => ({ email }))
          : [{ email: mailOptions.to }]

        try {
          // Use official Brevo API v3 transactional email endpoint
          const defaultClient = SibApiV3Sdk.ApiClient.instance
          const apiKey = defaultClient.authentications['api-key']
          apiKey.apiKey = brevoApiKey

          const apiInstance = new SibApiV3Sdk.TransactionalEmailsApi()
          const sendSmtpEmail = new SibApiV3Sdk.SendSmtpEmail()

          sendSmtpEmail.sender = sender
          sendSmtpEmail.to = recipients
          sendSmtpEmail.subject = mailOptions.subject
          sendSmtpEmail.htmlContent = mailOptions.html
          if (mailOptions.text) {
            sendSmtpEmail.textContent = mailOptions.text
          }

          const result = await apiInstance.sendTransacEmail(sendSmtpEmail)
          console.log(`✅ [BREVO EMAIL DISPATCH SUCCESS] MessageId: ${result?.messageId || result?.body?.messageId} to ${mailOptions.to}`)
          return { messageId: result?.messageId || result?.body?.messageId || `brevo-${Date.now()}` }
        } catch (apiError) {
          const errMsg = apiError?.response?.body?.message || apiError?.message || String(apiError)
          console.error(`❌ [BREVO API ERROR] Failed to send to ${mailOptions.to}:`, errMsg)

          if (String(errMsg).toLowerCase().includes('not yet activated')) {
            console.error(`🚨 [BREVO ACTIVATION REQUIRED] Brevo rejected transactional email dispatch because the Brevo account SMTP is not yet activated. Contact contact@brevo.com or validate your account at https://app.brevo.com to enable sending.`)
          }

          if (smtpTransporter) {
            console.log(`🔄 [EMAIL FALLBACK] Falling back to secondary SMTP for ${mailOptions.to}...`)
            return await smtpTransporter.sendMail(mailOptions)
          }

          throw new Error(`Brevo Dispatch Failed: ${errMsg}`)
        }
      },
    }
  }

  if (smtpTransporter) {
    return smtpTransporter
  }

  // Final fallback: console log transport for local dev / testing
  return {
    sendMail: async (mailOptions) => {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
      console.log(`📧 [EMAIL SERVICE MOCK] To: ${mailOptions.to}`)
      console.log(`📌 Subject: ${mailOptions.subject}`)
      console.log(`📝 Text Preview: ${mailOptions.text?.substring(0, 120)}...`)
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
      return { messageId: `mock-${Date.now()}` }
    }
  }
}

const transporter = createTransporter()
const EMAIL_FROM = process.env.EMAIL_FROM || '"HairX" <stcut8454@gmail.com>'

// Update appointment email dispatch state accurately in DB
const handleDispatchOutcome = async (mailOptions, success, err = null) => {
  const appointmentId = mailOptions?.metadata?.appointmentId
  if (!appointmentId) return

  try {
    const Appointment = require('../models/appointment.model')
    if (success) {
      await Appointment.findByIdAndUpdate(appointmentId, {
        emailSent: true,
        lastEmailSentAt: new Date(),
        $push: {
          emailLogs: {
            type: mailOptions.metadata.logType || 'EMAIL_SENT',
            sentTo: mailOptions.to,
            sentAt: new Date(),
          },
        },
      })
    } else {
      await Appointment.findByIdAndUpdate(appointmentId, {
        emailSent: false,
        $push: {
          emailLogs: {
            type: 'DISPATCH_FAILED',
            sentTo: mailOptions.to,
            error: err ? err.message : 'Unknown dispatch error',
            sentAt: new Date(),
          },
        },
      })
    }
  } catch (dbErr) {
    // Non-blocking log
  }
}

// ── BullMQ & Connection Setup ─────────────────────────────
const isRedisEnabled =
  process.env.NODE_ENV !== 'test' &&
  (process.env.REDIS_ENABLED ?? 'true').toLowerCase() !== 'false'
const isRedisConfigured = Boolean(
  process.env.REDIS_URL || process.env.REDIS_HOST || process.env.REDISHOST
)

const hostStr = process.env.REDIS_HOST || process.env.REDISHOST || ''
const isUpstashConn = hostStr.includes('upstash.io') || (process.env.REDIS_URL || '').includes('upstash.io')

const redisConnection = process.env.REDIS_URL
  ? {
      url: process.env.REDIS_URL,
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      connectTimeout: 3000,
      retryStrategy: (times) => (times > 3 ? null : 1000),
    }
  : {
      host: hostStr || 'localhost',
      port: Number(process.env.REDIS_PORT || process.env.REDISPORT) || 6379,
      password: process.env.REDIS_PASSWORD || process.env.REDISPASSWORD || undefined,
      ...(isUpstashConn && { tls: { rejectUnauthorized: false } }),
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      connectTimeout: 3000,
      retryStrategy: (times) => (times > 3 ? null : 1000),
    }

let emailQueue = null
let emailWorker = null
let isRedisConnected = false

if (isRedisEnabled && isRedisConfigured) {
  try {
    emailQueue = new Queue('emailQueue', {
      connection: redisConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    })

    // Handle connection error gracefully without flooding console logs
    emailQueue.on('error', (err) => {
      isRedisConnected = false
    })

    emailWorker = new Worker(
      'emailQueue',
      async (job) => {
        const mailOptions = job.data
        try {
          await createTransporter().sendMail(mailOptions)
          await handleDispatchOutcome(mailOptions, true)
          if (logger.info) logger.info(`BullMQ Worker: Sent email [${job.id}] to ${mailOptions.to}`)
        } catch (err) {
          await handleDispatchOutcome(mailOptions, false, err)
          console.warn(`⚠️ [EMAIL DISPATCH WARN] Could not send email (${err.message}). Printing mail to console:`)
          console.log(`📧 To: ${mailOptions.to}`)
          console.log(`📌 Subject: ${mailOptions.subject}`)
          console.log(`📝 Text: ${mailOptions.text}`)
        }
      },
      { connection: redisConnection }
    )

    emailWorker.on('ready', () => {
      isRedisConnected = true
      console.log('⚡ BullMQ Email Queue & Worker connected to Redis.')
    })

    emailWorker.on('error', (err) => {
      isRedisConnected = false
    })

    emailWorker.on('failed', (job, err) => {
      console.error(`❌ [BULLMQ EMAIL FAILED] Job [${job?.id}] to ${job?.data?.to}: ${err.message}`)
    })
  } catch (err) {
    isRedisConnected = false
    emailQueue = null
  }
} else {
  console.log('ℹ️ Redis not configured for BullMQ — using non-blocking async dispatch fallback.')
}

/**
 * Dispatch Mail helper with BullMQ / Async Fallback
 */
const dispatchEmail = async (mailOptions) => {
  if (emailQueue && isRedisConnected) {
    try {
      await emailQueue.add('sendMailJob', mailOptions)
      return
    } catch (err) {
      isRedisConnected = false
    }
  }

  // Fallback direct non-blocking send
  setImmediate(async () => {
    try {
      await createTransporter().sendMail(mailOptions)
      await handleDispatchOutcome(mailOptions, true)
    } catch (err) {
      await handleDispatchOutcome(mailOptions, false, err)
      console.warn(`⚠️ [EMAIL DISPATCH WARN] To: ${mailOptions.to} — ${err.message}`)
      console.log(`📧 Mock Fallback To: ${mailOptions.to}`)
      console.log(`📌 Subject: ${mailOptions.subject}`)
      console.log(`📝 Text: ${mailOptions.text}`)
    }
  })
}

// Sanitize dynamic user inputs for safe HTML email rendering
const escapeHtml = (str) => {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Shared HTML Template Base
const wrapTemplate = (title, content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090d16; margin: 0; padding: 24px; color: #f8fafc; }
    .container { max-width: 580px; margin: 0 auto; background: #111827; border-radius: 20px; overflow: hidden; border: 1px solid #1e293b; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 32px 28px; text-align: center; border-b: 1px solid #1e293b; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px; }
    .header span { color: #818cf8; }
    .content { padding: 32px 28px; background-color: #111827; }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 9999px; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 20px; }
    .badge-confirmed { background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); }
    .badge-cancelled { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); }
    .badge-rescheduled { background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3); }
    .badge-completed { background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); }
    .details-box { background: #0b101d; border: 1px solid #1e293b; border-radius: 14px; padding: 20px; margin: 20px 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #1e293b; font-size: 13.5px; }
    .detail-row:last-child { border-bottom: none; }
    .detail-label { color: #94a3b8; font-weight: 500; }
    .detail-value { font-weight: 600; color: #f8fafc; text-align: right; }
    .footer { background: #0b101d; text-align: center; padding: 24px; font-size: 12px; color: #64748b; border-t: 1px solid #1e293b; }
    a { color: #818cf8; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header" style="background: linear-gradient(135deg, #090d16 0%, #1e1b4b 100%); padding: 30px 28px; text-align: center; border-bottom: 1px solid #1e293b;">
      <h1 style="margin:0; font-size: 26px; font-weight: 800; color: #ffffff; letter-spacing: 2px; text-transform: uppercase;">Hair<span style="color: #d49b45;">X</span></h1>
      <p style="margin: 4px 0 0 0; font-size: 11px; font-weight: 700; color: #94a3b8; letter-spacing: 3px; text-transform: uppercase;">BOOK YOUR STYLE</p>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>Thank you for choosing HairX.</p>
      <p>© ${new Date().getFullYear()} HairX. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
`

/**
 * Send Booking Confirmation Email (Sent immediately when customer books)
 */
const sendBookingConfirmationEmail = async ({ to, customerName, salonName, branchName, serviceName, staffName, date, time, price, bookingId }) => {
  if (!to) return

  const displaySalon = salonName || 'Salon'
  const displayService = serviceName || 'Service'
  const subject = `Booking Received — ${displaySalon} (#${String(bookingId).slice(-6)})`

  const safeCustomer = escapeHtml(customerName || 'Valued Client')
  const safeSalon = escapeHtml(displaySalon)
  const safeBranch = branchName ? `(${escapeHtml(branchName)})` : ''
  const safeService = escapeHtml(displayService)
  const safeStaff = escapeHtml(staffName || 'Any Available Staff')
  const safeDate = escapeHtml(date || '')
  const safeTime = time ? ` &nbsp;•&nbsp; ${escapeHtml(time)}` : ''
  const safePrice = escapeHtml(price || '0')
  const safeBookingId = escapeHtml(bookingId || '')

  const html = wrapTemplate('Booking Confirmed', `
    <div class="badge badge-confirmed">✓ BOOKING SUBMITTED</div>
    <h2 style="margin-top:0; color:#ffffff;">Thank You for Your Booking, ${safeCustomer}!</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      Your appointment request for <strong style="color:#818cf8;">${safeService}</strong> at <strong style="color:#ffffff;">${safeSalon}</strong> has been received!
    </p>

    <!-- Prominently Highlighted Date & Time Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px 0;">🗓 APPOINTMENT DATE &amp; TIME</p>
      <p style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">${safeDate}${safeTime}</p>
    </div>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon</span>
        <span class="detail-value" style="color:#818cf8; font-weight:700;">${safeSalon} ${safeBranch}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Service</span>
        <span class="detail-value" style="color:#ffffff; font-weight:700;">${safeService}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Specialist</span>
        <span class="detail-value">${safeStaff}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Price</span>
        <span class="detail-value" style="color:#34d399;">₹${safePrice}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Booking ID</span>
        <span class="detail-value">#${safeBookingId}</span>
      </div>
    </div>

    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">
      Your request is currently awaiting salon confirmation. You will receive a notification as soon as the salon accepts your appointment.
    </p>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Thank you for your booking! Your appointment at ${displaySalon} for ${displayService} on ${date} ${time ? `at ${time}` : ''} is received. Booking ID: ${bookingId}`,
    html,
    metadata: {
      appointmentId: bookingId,
      logType: 'BOOKING_SUBMITTED',
    },
  })
}

/**
 * Send Appointment Status Email (Accepted, Completed Thank You, Cancelled)
 */
const sendAppointmentStatusEmail = async ({ to, customerName, status, salonName, serviceName, date, time, bookingId, cancellationReason }) => {
  if (!to) return

  const displaySalon = salonName || 'Salon'
  const displayService = serviceName || 'Service'

  const safeCustomer = escapeHtml(customerName || 'Valued Client')
  const safeSalon = escapeHtml(displaySalon)
  const safeService = escapeHtml(displayService)
  const safeDate = escapeHtml(date || '')
  const safeTime = time ? ` &nbsp;•&nbsp; ${escapeHtml(time)}` : ''
  const safeReason = escapeHtml(cancellationReason || '')

  let badgeClass = 'badge-confirmed'
  let subject = `Appointment Status Update: ${status} — ${displaySalon}`
  let heading = `Hello ${safeCustomer},`
  let subtext = `Your appointment status has been updated to <strong style="color:#ffffff;">${escapeHtml(status)}</strong>.`

  if (status === 'CONFIRMED') {
    badgeClass = 'badge-confirmed'
    subject = `Appointment Accepted! 🎉 — ${displaySalon}`
    heading = `Great news, ${safeCustomer}!`
    subtext = `Your appointment for <strong style="color:#818cf8;">${safeService}</strong> has been <strong style="color:#34d399;">ACCEPTED</strong> by <strong style="color:#ffffff;">${safeSalon}</strong>. We look forward to hosting you!`
  } else if (status === 'COMPLETED') {
    badgeClass = 'badge-completed'
    subject = `Thank You for Visiting ${displaySalon}! 🌟`
    heading = `Thank You for Visiting Us, ${safeCustomer}!`
    subtext = `We hope you enjoyed your <strong style="color:#818cf8;">${safeService}</strong> service at <strong style="color:#ffffff;">${safeSalon}</strong>! Thank you for choosing us today.`
  } else if (status === 'CANCELLED') {
    badgeClass = 'badge-cancelled'
    subject = `Appointment Cancelled — ${displaySalon}`
    heading = `Appointment Cancelled`
    subtext = `Your appointment for <strong style="color:#f87171;">${safeService}</strong> at ${safeSalon} was cancelled.`
  }

  const html = wrapTemplate(`Appointment ${status}`, `
    <div class="badge ${badgeClass}">${status === 'CONFIRMED' ? '✓ ACCEPTED & CONFIRMED' : status === 'COMPLETED' ? '✨ SERVICE COMPLETED' : escapeHtml(status)}</div>
    <h2 style="margin-top:0; color:#ffffff;">${heading}</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">${subtext}</p>

    <!-- Prominently Highlighted Date & Time Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px 0;">🗓 APPOINTMENT DATE &amp; TIME</p>
      <p style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">${safeDate}${safeTime}</p>
    </div>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon</span>
        <span class="detail-value" style="color:#818cf8; font-weight:700;">${safeSalon}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Service</span>
        <span class="detail-value" style="color:#ffffff; font-weight:700;">${safeService}</span>
      </div>
      ${safeReason ? `
      <div class="detail-row">
        <span class="detail-label">Reason</span>
        <span class="detail-value" style="color:#f87171;">${safeReason}</span>
      </div>` : ''}
    </div>

    ${status === 'COMPLETED' ? `
      <div style="background: rgba(129, 140, 248, 0.1); border: 1px solid rgba(129, 140, 248, 0.3); border-radius: 12px; padding: 16px; text-align: center; margin-top: 20px;">
        <p style="color: #818cf8; font-weight: 600; margin: 0 0 6px 0; font-size: 14px;">How was your experience?</p>
        <p style="color: #94a3b8; font-size: 12.5px; margin: 0;">Open your mobile app to rate your appointment and leave a review!</p>
      </div>
    ` : ''}
  `)

  const logType = status === 'CONFIRMED' ? 'APPOINTMENT_ACCEPTED' : status === 'COMPLETED' ? 'THANK_YOU_SENT' : `STATUS_${status}`
  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `${heading} ${subtext} Date: ${date} ${time ? `at ${time}` : ''}.`,
    html,
    metadata: {
      appointmentId: bookingId,
      logType,
    },
  })
}

/**
 * Send Reschedule Confirmation Email
 */
const sendRescheduleConfirmationEmail = async ({ to, customerName, salonName, serviceName, oldDate, oldTime, newDate, newTime, bookingId }) => {
  if (!to) return

  const safeCustomer = escapeHtml(customerName || 'Valued Client')
  const safeSalon = escapeHtml(salonName || 'Salon')
  const safeService = escapeHtml(serviceName || 'Service')
  const safeOldDate = escapeHtml(oldDate || '')
  const safeOldTime = escapeHtml(oldTime || '')
  const safeNewDate = escapeHtml(newDate || '')
  const safeNewTime = escapeHtml(newTime || '')

  const subject = `Appointment Rescheduled - ${safeSalon}`
  const html = wrapTemplate('Appointment Rescheduled', `
    <div class="badge badge-rescheduled">🗓 RESCHEDULED</div>
    <h2 style="margin-top:0; color:#ffffff;">Hello ${safeCustomer},</h2>
    <p style="color:#cbd5e1; font-size:14px;">Your appointment at <strong>${safeSalon}</strong> has been successfully rescheduled.</p>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Service</span>
        <span class="detail-value">${safeService}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Previous Slot</span>
        <span class="detail-value" style="text-decoration: line-through; color: #64748b;">${safeOldDate} at ${safeOldTime}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">New Slot</span>
        <span class="detail-value" style="color: #818cf8; font-weight: bold;">${safeNewDate} at ${safeNewTime}</span>
      </div>
    </div>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Your appointment at ${salonName || 'Salon'} has been rescheduled to ${newDate} at ${newTime}.`,
    html
  })
}

/**
 * Send Booking Reminder Email
 * Sent when a customer selected a slot but did not complete the booking.
 */
const sendBookingReminderEmail = async ({ to, customerName, salonName, branchName, serviceName, staffName, date, time, price }) => {
  if (!to) return

  const displaySalon = salonName || 'Salon'
  const displayService = serviceName || 'Service'
  const subject = `Your slot at ${displaySalon} is still waiting`

  const safeCustomer = escapeHtml(customerName || 'Valued Client')
  const safeSalon = escapeHtml(displaySalon)
  const safeBranch = branchName ? `(${escapeHtml(branchName)})` : ''
  const safeService = escapeHtml(displayService)
  const safeStaff = escapeHtml(staffName || 'Any Available Specialist')
  const safeDate = escapeHtml(date || '')
  const safeTime = time ? ` &nbsp;•&nbsp; ${escapeHtml(time)}` : ''
  const safePrice = escapeHtml(price || '0')

  const html = wrapTemplate('Complete Your Booking', `
    <div class="badge badge-rescheduled">⏳ SLOT ON HOLD</div>
    <h2 style="margin-top:0; color:#ffffff;">Still thinking it over, ${safeCustomer}?</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      Your appointment for <strong style="color:#818cf8;">${safeService}</strong> at
      <strong style="color:#ffffff;">${safeSalon}</strong> is still available, but we can
      only hold your slot for a short time.
    </p>

    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px 0;">🗓 YOUR HELD SLOT</p>
      <p style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">${safeDate}${safeTime}</p>
    </div>

    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon</span>
        <span class="detail-value" style="color:#818cf8; font-weight:700;">${safeSalon} ${safeBranch}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Service</span>
        <span class="detail-value" style="color:#ffffff; font-weight:700;">${safeService}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Specialist</span>
        <span class="detail-value">${safeStaff}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Price</span>
        <span class="detail-value" style="color:#34d399;">₹${safePrice}</span>
      </div>
    </div>

    <div style="background: rgba(129, 140, 248, 0.1); border: 1px solid rgba(129, 140, 248, 0.3); border-radius: 12px; padding: 16px; text-align: center; margin-top: 20px;">
      <p style="color: #818cf8; font-weight: 600; margin: 0 0 6px 0; font-size: 14px;">Open the HairX app to complete your booking.</p>
      <p style="color: #94a3b8; font-size: 12.5px; margin: 0;">If your slot is no longer available, you can pick another time in the app.</p>
    </div>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Your ${displayService} slot at ${displaySalon} on ${date} ${time ? `at ${time}` : ''} is still waiting. Open the HairX app to complete your booking before the slot is released.`,
    html,
    metadata: {
      logType: 'BOOKING_REMINDER',
    },
  })
}

/**
 * Send Owner Registration Received Email (Thanks & Pending Approval)
 */
const sendOwnerRegistrationReceivedEmail = async ({ to, ownerName, salonName }) => {
  if (!to) return

  const safeOwner = escapeHtml(ownerName || 'Salon Owner')
  const safeSalon = escapeHtml(salonName || 'Salon')

  const subject = `Registration Received — ${safeSalon}`
  const html = wrapTemplate('Registration Received', `
    <div class="badge badge-rescheduled">⏳ PENDING APPROVAL</div>
    <h2 style="margin-top:0; color:#ffffff;">Hello ${safeOwner},</h2>
    <p style="color:#cbd5e1; font-size:14px; line-height:1.6;">Thank you for registering your salon <strong>"${safeSalon}"</strong> on HairX!</p>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon Name</span>
        <span class="detail-value">${safeSalon}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Owner Name</span>
        <span class="detail-value">${safeOwner}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Status</span>
        <span class="detail-value" style="color: #fbbf24; font-weight: bold;">PENDING ADMIN REVIEW</span>
      </div>
    </div>

    <p style="color: #94a3b8; font-size: 14px; line-height: 1.6;">
      Our platform superadmin team has received your request and is currently reviewing your registration. Once approved, you will be able to log in to your Salon Panel using your registered email and password.
    </p>

    <p style="color: #64748b; font-size: 13px; margin-top: 20px;">
      Account activations are typically processed within 24 hours. Thank you for your patience!
    </p>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Hello ${ownerName}, thank you for registering your salon "${salonName}". Your registration request has been received and is currently awaiting admin approval. Activations are typically completed within 24 hours.`,
    html
  })
}

/**
 * Send Owner Registration Approved Email
 */
const sendOwnerRegistrationApprovedEmail = async ({ to, ownerName, salonName }) => {
  if (!to) return

  const safeOwner = escapeHtml(ownerName || 'Salon Owner')
  const safeSalon = escapeHtml(salonName || 'Salon')
  const safeEmail = escapeHtml(to)

  const subject = `Account Approved! Welcome to HairX — ${safeSalon}`
  const html = wrapTemplate('Account Approved', `
    <div class="badge badge-confirmed">✓ APPROVED & ACTIVATED</div>
    <h2 style="margin-top:0; color:#ffffff;">Congratulations, ${safeOwner}!</h2>
    <p style="color:#cbd5e1; font-size:14px; line-height:1.6;">Great news! Your registration request for <strong>"${safeSalon}"</strong> has been approved by our superadmin team.</p>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon Name</span>
        <span class="detail-value">${safeSalon}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Login Email</span>
        <span class="detail-value">${safeEmail}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Account Status</span>
        <span class="detail-value" style="color: #34d399; font-weight: bold;">ACTIVE</span>
      </div>
    </div>

    <p style="color: #94a3b8; font-size: 14px; line-height: 1.6;">
      You can now log in to the Salon Panel using your email and the password you created during registration to set up your branches, staff, and services.
    </p>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Congratulations ${ownerName}! Your salon "${salonName}" registration has been approved. You can now log in to your Salon Panel.`,
    html
  })
}

/**
 * Send Owner Registration Rejected Email
 */
const sendOwnerRegistrationRejectedEmail = async ({ to, ownerName, salonName, note }) => {
  if (!to) return

  const safeOwner = escapeHtml(ownerName || 'Salon Owner')
  const safeSalon = escapeHtml(salonName || 'Salon')
  const safeNote = escapeHtml(note || '')

  const subject = `Registration Request Update — ${safeSalon}`
  const html = wrapTemplate('Registration Update', `
    <div class="badge badge-cancelled">❌ REQUEST NOT APPROVED</div>
    <h2 style="margin-top:0; color:#ffffff;">Hello ${safeOwner},</h2>
    <p style="color:#cbd5e1; font-size:14px;">We reviewed your registration request for <strong>"${safeSalon}"</strong>.</p>
    
    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Salon Name</span>
        <span class="detail-value">${safeSalon}</span>
      </div>
      ${safeNote ? `
      <div class="detail-row">
        <span class="detail-label">Admin Note</span>
        <span class="detail-value" style="color: #f87171;">${safeNote}</span>
      </div>` : ''}
    </div>

    <p style="color: #94a3b8; font-size: 14px; line-height: 1.6;">
      If you have any questions or feel this was a mistake, please reach out to our platform support team.
    </p>
  `)

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Hello ${ownerName}, your registration request for "${salonName}" was not approved.${note ? ` Reason: ${note}` : ''}`,
    html
  })
}

/**
 * Send Password Reset OTP Email (6-Digit OTP)
 */
const sendPasswordResetOtpEmail = async ({ to, userName, otp }) => {
  if (!to) return;

  const safeUser = escapeHtml(userName || "User");
  const safeOtp = escapeHtml(otp || "");

  const subject = `Your Password Reset OTP Code: ${otp}`;
  const html = wrapTemplate("Password Reset Verification", `
    <div class="badge badge-rescheduled">🔒 SECURITY VERIFICATION</div>
    <h2 style="margin-top:0; color:#ffffff;">Password Reset Request</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      Hello ${safeUser}, we received a request to reset your password. Use the verification code below:
    </p>

    <!-- Prominently Highlighted OTP Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 24px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; margin: 0 0 8px 0;">YOUR 6-DIGIT VERIFICATION CODE</p>
      <p style="color: #ffffff; font-size: 36px; font-weight: 800; margin: 0; letter-spacing: 8px; font-family: monospace;">${safeOtp}</p>
    </div>

    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">
      This code is valid for <strong>15 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
    </p>
  `);

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Your password reset OTP code is ${otp}. It is valid for 15 minutes.`,
    html,
  });
};

const os = require('os');

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

/**
 * Send Email Verification Link (Account Activation)
 */
const sendEmailVerificationLink = async ({ to, userName, token }) => {
  if (!to || !token) return;

  const port = process.env.PORT || 6969;
  const fallbackBase =
    process.env.NODE_ENV === 'production'
      ? 'https://api.hairxsalon.com'
      : `http://${getLocalIp()}:${port}`;
  const rawBaseUrl = process.env.API_BASE_URL || process.env.APP_BASE_URL || fallbackBase;
  const baseUrl = String(rawBaseUrl).replace(/\/+$/, '');
  const verifyUrl = `${baseUrl}/api/v1/auth/verify-email-landing?token=${token}`;

  const safeUser = escapeHtml(userName || "Valued Member");
  const safeVerifyUrl = escapeHtml(verifyUrl);

  const subject = "Confirm your HairX email address";
  const html = wrapTemplate("Confirm Your Email", `
    <div class="badge badge-rescheduled">✉️ EMAIL VERIFICATION</div>
    <h2 style="margin-top:0; color:#ffffff;">Confirm Your Account, ${safeUser}!</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      Thank you for creating an account with <strong>HairX</strong>. Tap the button below to confirm your email address and activate your account:
    </p>

    <!-- Prominently Highlighted Verification Link Button -->
    <div style="text-align: center; margin: 32px 0;">
      <a href="${verifyUrl}" style="background: linear-gradient(135deg, #d49b45 0%, #c48b36 100%); color: #ffffff; display: inline-block; padding: 14px 32px; border-radius: 12px; font-weight: 700; font-size: 15px; text-decoration: none; box-shadow: 0 10px 20px rgba(196, 139, 54, 0.3);">
        Confirm My Email Address
      </a>
    </div>

    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; text-align: center;">
      Link not working? Copy and paste this URL into your web browser:<br/>
      <a href="${verifyUrl}" style="color: #d49b45; word-break: break-all;">${safeVerifyUrl}</a>
    </p>

    <p style="color: #64748b; font-size: 12.5px; line-height: 1.5; margin-top: 24px;">
      This link expires in <strong>1 hour</strong>. If you did not create an account with HairX, you can safely ignore this email.
    </p>
  `);

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`✉️ [EMAIL VERIFICATION DISPATCH] To: ${to}`);
  console.log(`🔗 [VERIFICATION LINK]: ${verifyUrl}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Confirm your HairX email address: ${verifyUrl}`,
    html,
  });
};

/**
 * Send Welcome Email for Google Sign-In & Email Verification completion
 */
const sendWelcomeOAuthEmail = async ({ to, userName, provider = "Google" }) => {
  if (!to) return;

  const isGoogle = String(provider).toLowerCase() === "google";
  const safeUser = escapeHtml(userName || "Valued Member");
  const subject = `Welcome to HairX, ${safeUser}! 🎉`;
  const badgeText = isGoogle ? "✓ VERIFIED WITH GOOGLE" : "✓ ACCOUNT ACTIVATED";
  const bodyText = isGoogle
    ? "Your account has been successfully signed up using <strong>Google Sign-In</strong>."
    : "Your email address has been successfully verified and your HairX account is now fully active!";

  const html = wrapTemplate("Welcome to HairX", `
    <div class="badge badge-confirmed">${badgeText}</div>
    <h2 style="margin-top:0; color:#ffffff;">Welcome to HairX, ${safeUser}!</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      ${bodyText}
    </p>

    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px 0;">✨ YOUR HAIRX ACCOUNT IS ACTIVE</p>
      <p style="color: #ffffff; font-size: 18px; font-weight: 800; margin: 0;">Explore &amp; Book Top Rated Luxury Salons Near You</p>
    </div>

    <p style="color: #94a3b8; font-size: 13.5px; line-height: 1.6;">
      You can now browse top-rated salons, view specialist schedules, and book instant appointments anytime.
    </p>
  `);

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`✉️ [WELCOME EMAIL DISPATCH] To: ${to} (Provider: ${provider})`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `Welcome to HairX, ${userName || "Valued Member"}! Your account is active.`,
    html,
  });
};

/**
 * Send New Booking Alert to Salon Manager / Owner
 */
const sendNewBookingAlertToSalon = async ({ to, ownerOrManagerName, customerName, customerPhone, salonName, branchName, serviceName, staffName, date, time, bookingId }) => {
  if (!to) return;

  const safeManager = escapeHtml(ownerOrManagerName || 'Salon Team');
  const safeCustomer = escapeHtml(customerName || 'Customer');
  const safePhone = escapeHtml(customerPhone || '');
  const safeSalon = escapeHtml(salonName || 'Salon');
  const safeService = escapeHtml(serviceName || 'Service');
  const safeStaff = escapeHtml(staffName || 'Any Specialist');
  const safeDate = escapeHtml(date || '');
  const safeTime = time ? ` &nbsp;•&nbsp; ${escapeHtml(time)}` : '';
  const safeBookingId = escapeHtml(bookingId || '');

  const subject = `🔔 New Booking Received — ${safeCustomer} (#${String(bookingId).slice(-6)})`;
  const html = wrapTemplate('New Appointment Alert', `
    <div class="badge badge-rescheduled">🔔 NEW BOOKING REQUEST</div>
    <h2 style="margin-top:0; color:#ffffff;">Hello ${safeManager},</h2>
    <p style="color:#cbd5e1; font-size:14.5px; line-height:1.6;">
      A new customer appointment has just been requested for <strong>${safeSalon}</strong>!
    </p>

    <!-- Prominently Highlighted Date & Time Banner -->
    <div style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); border: 1px solid #6366f1; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; box-shadow: 0 10px 25px rgba(99, 102, 241, 0.2);">
      <p style="color: #a5b4fc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; margin: 0 0 6px 0;">🗓 SCHEDULED APPOINTMENT TIME</p>
      <p style="color: #ffffff; font-size: 22px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">${safeDate}${safeTime}</p>
    </div>

    <div class="details-box">
      <div class="detail-row">
        <span class="detail-label">Customer Name</span>
        <span class="detail-value" style="color:#ffffff; font-weight:700;">${safeCustomer}</span>
      </div>
      ${safePhone ? `
      <div class="detail-row">
        <span class="detail-label">Customer Phone</span>
        <span class="detail-value" style="color:#34d399;">${safePhone}</span>
      </div>` : ''}
      <div class="detail-row">
        <span class="detail-label">Service Requested</span>
        <span class="detail-value" style="color:#818cf8; font-weight:700;">${safeService}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Assigned Specialist</span>
        <span class="detail-value">${safeStaff}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Booking ID</span>
        <span class="detail-value">#${safeBookingId}</span>
      </div>
    </div>

    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5;">
      Please log in to your Salon Management Panel to accept or manage this appointment.
    </p>
  `);

  await dispatchEmail({
    from: EMAIL_FROM,
    to,
    subject,
    text: `New booking received from ${customerName} for ${serviceName} on ${date} at ${time}. Log in to your Salon Panel to review.`,
    html,
  });
};

module.exports = {
  sendBookingConfirmationEmail,
  sendAppointmentStatusEmail,
  sendRescheduleConfirmationEmail,
  sendBookingReminderEmail,
  sendNewBookingAlertToSalon,
  sendOwnerRegistrationReceivedEmail,
  sendOwnerRegistrationApprovedEmail,
  sendOwnerRegistrationRejectedEmail,
  sendPasswordResetOtpEmail,
  sendEmailVerificationLink,
  sendWelcomeOAuthEmail,
  escapeHtml,
  emailQueue,
  emailWorker,
};
