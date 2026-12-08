const AppError = require('../utils/AppError')
const {
  upsertBookingIntent,
  clearBookingIntent,
  getActiveBookingIntent,
} = require('../services/bookingIntent.service')

const requireCustomer = (req) => {
  if (req.user.role !== 'customer') {
    throw new AppError('This endpoint is for customers only', 403)
  }
}

// POST /api/v1/appointments/intent
// body: { slotId, serviceIds: [...] }
const saveBookingIntent = async (req, res, next) => {
  try {
    requireCustomer(req)

    const { slotId, serviceIds, serviceId } = req.body || {}

    const result = await upsertBookingIntent({
      customerId: req.user.userId,
      slotId,
      serviceIds:
        Array.isArray(serviceIds) && serviceIds.length > 0
          ? serviceIds
          : serviceId
            ? [serviceId]
            : [],
    })

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    next(error)
  }
}

// GET /api/v1/appointments/intent
const getBookingIntent = async (req, res, next) => {
  try {
    requireCustomer(req)

    const intent = await getActiveBookingIntent({
      customerId: req.user.userId,
    })

    res.status(200).json({
      success: true,
      data: { intent },
    })
  } catch (error) {
    next(error)
  }
}

// DELETE /api/v1/appointments/intent
const removeBookingIntent = async (req, res, next) => {
  try {
    requireCustomer(req)

    const cleared = await clearBookingIntent({
      customerId: req.user.userId,
    })

    res.status(200).json({
      success: true,
      data: { cleared },
    })
  } catch (error) {
    next(error)
  }
}

module.exports = {
  saveBookingIntent,
  getBookingIntent,
  removeBookingIntent,
}
