const mongoose = require('mongoose')
const Salon = require('../models/salon.model')
const Branch = require('../models/branch.model')
const Service = require('../models/service.model')
const Slot = require('../models/slot.model')
const Appointment = require('../models/appointment.model')
const User = require('../models/user.model')
const AppError = require('../utils/AppError')
const parsePagination = require('../utils/pagination')
const dayjs = require('dayjs')
const { getCache, setCache, delCache, delCachePattern } = require('../services/cache.service')
const { isBranchOpen } = require('../utils/salonStatus')
const { normalizeCitySlug, getCityAliases, buildCityRegex } = require('../utils/city')
const { verifyAccessToken } = require('../utils/token')

const clampQueryStr = (val, maxLen = 64) =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : ''

function createCityQuery(cleanCity) {
  if (!cleanCity) return null
  const slug = normalizeCitySlug(cleanCity) || cleanCity.toLowerCase().trim()
  const aliases = getCityAliases(slug)
  const regex = buildCityRegex(slug)
  return {
    $or: [
      { citySlug: { $in: aliases } },
      ...(regex ? [{ citySlug: regex }, { 'address.city': regex }] : [])
    ]
  }
}

async function getRatingsMapForSalons(salonIds) {
  if (!Array.isArray(salonIds) || salonIds.length === 0) return {}
  try {
    const stringIds = salonIds.map((id) => (id ? id.toString() : null)).filter(Boolean)
    const objectIds = stringIds.map((id) => {
      try { return new mongoose.Types.ObjectId(id) } catch (e) { return null }
    }).filter(Boolean)

    const branches = await Branch.find({
      $or: [
        { salonId: { $in: objectIds } },
        { salonId: { $in: stringIds } }
      ]
    }).select('_id salonId').lean()

    const branchToSalonMap = {}
    const branchObjectIds = []
    const branchStringIds = []

    branches.forEach((b) => {
      if (b._id) {
        const bStr = b._id.toString()
        const sStr = b.salonId ? b.salonId.toString() : null
        if (sStr) {
          branchToSalonMap[bStr] = sStr
          branchStringIds.push(bStr)
          try {
            branchObjectIds.push(new mongoose.Types.ObjectId(bStr))
          } catch (e) {}
        }
      }
    })

    const apptMatch = {
      $or: [
        { salonId: { $in: objectIds } },
        { salonId: { $in: stringIds } }
      ],
      'rating.score': { $ne: null, $gt: 0 }
    }

    if (branchStringIds.length > 0) {
      apptMatch.$or.push(
        { branchId: { $in: branchObjectIds } },
        { branchId: { $in: branchStringIds } }
      )
    }

    const appointments = await Appointment.find(apptMatch)
      .select('rating salonId branchId')
      .limit(5000)
      .lean()

    const map = {}
    appointments.forEach((app) => {
      let sId = app.salonId ? app.salonId.toString() : null
      if (!sId && app.branchId) {
        sId = branchToSalonMap[app.branchId.toString()]
      }
      if (sId) {
        if (!map[sId]) {
          map[sId] = { totalScore: 0, totalReviews: 0 }
        }
        map[sId].totalScore += app.rating.score
        map[sId].totalReviews += 1
      }
    })

    const result = {}
    Object.keys(map).forEach((sId) => {
      const item = map[sId]
      if (item.totalReviews > 0) {
        result[sId] = {
          avgScore: Math.round((item.totalScore / item.totalReviews) * 10) / 10,
          totalReviews: item.totalReviews
        }
      }
    })

    return result
  } catch (err) {
    console.warn('[browse.controller] Rating aggregation error:', err.message)
    return {}
  }
}

function resolveSalonRating(salon, ratingMap = {}) {
  const sid = salon._id ? salon._id.toString() : (salon.id ? salon.id.toString() : null)
  const apptRating = sid ? ratingMap[sid] : null

  if (apptRating && apptRating.totalReviews > 0) {
    return {
      avgScore: apptRating.avgScore,
      totalReviews: apptRating.totalReviews,
      reviewsCount: apptRating.totalReviews
    }
  }

  if (salon.rating !== undefined && salon.rating !== null) {
    if (typeof salon.rating === 'object') {
      const score = salon.rating.avgScore || salon.rating.average || salon.rating.score || 5.0
      const reviews = (typeof salon.rating.totalReviews === 'number')
        ? salon.rating.totalReviews
        : ((typeof salon.rating.reviewsCount === 'number') ? salon.rating.reviewsCount : 0)
      return {
        avgScore: score,
        totalReviews: reviews,
        reviewsCount: reviews
      }
    }
    if (typeof salon.rating === 'number' && salon.rating > 0) {
      const revCount = typeof salon.reviewsCount === 'number' ? salon.reviewsCount : (typeof salon.totalReviews === 'number' ? salon.totalReviews : 0)
      return {
        avgScore: salon.rating,
        totalReviews: revCount,
        reviewsCount: revCount
      }
    }
  }

  return {
    avgScore: 5.0,
    totalReviews: 0,
    reviewsCount: 0
  }
}

// ================================
// GET /api/v1/browse/initial-load
// public — consolidated initial dataset for fast startup
// Loads Salons, Locations, Services (with images & pricing), Specialists/Staff, and Available Slots
// ================================
const getInitialLoad = async (req, res, next) => {
  try {
    const rawDate = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : dayjs().format('YYYY-MM-DD')
    const cleanCity = typeof req.query.city === 'string'
      ? req.query.city.split(',')[0].trim().toLowerCase().slice(0, 64)
      : null
    const date = rawDate
    const cacheKey = `initial_load:${cleanCity || 'all'}:${date}`

    const cachedData = await getCache(cacheKey)
    if (cachedData) {
      return res.status(200).json({
        success: true,
        cached: true,
        data: cachedData
      })
    }

    // 1. Fetch Locations / Branches in city first if city parameter is provided
    let targetSalonIds = null
    const branchFilter = { isActive: true, deactivatedByAdmin: { $ne: true } }
    if (cleanCity) {
      const cityCond = createCityQuery(cleanCity)
      const cityBranches = await Branch.find({ ...cityCond, isActive: true }).select('salonId').lean()
      targetSalonIds = cityBranches.map((b) => b.salonId)
    }

    if (cleanCity && (!targetSalonIds || targetSalonIds.length === 0)) {
      const emptyData = {
        salons: [],
        branches: [],
        services: [],
        staff: [],
        slotsBySpecialist: [],
        fetchedAt: new Date().toISOString()
      }
      await setCache(cacheKey, emptyData, 300)
      return res.status(200).json({
        success: true,
        cached: false,
        data: emptyData
      })
    }

    const salonFilter = { isActive: true, deactivatedByAdmin: { $ne: true } }
    if (targetSalonIds) {
      salonFilter._id = { $in: targetSalonIds }
      branchFilter.salonId = { $in: targetSalonIds }
    }

    const salons = await Salon.find(salonFilter)
      .populate('owner', 'name ownerCode')
      .select('name description contactEmail contactPhone logo banner coverImage images rating')
      .limit(200)
      .lean()

    const salonIds = salons.map((s) => s._id)
    const ratingMap = await getRatingsMapForSalons(salonIds)

    const branches = await Branch.find(branchFilter)
      .populate('salonId', 'name logo')
      .select('salonId name branchCode ownerCode address contactPhone contactEmail workingHours slotDurationMinutes managerId images')
      .limit(500)
      .lean()

    const branchIds = branches.map((b) => b._id)

    // 3-5. Fetch services, staff and slots in parallel
    const [services, staffMembers, availableSlots] = await Promise.all([
      Service.find({ branchId: { $in: branchIds }, isActive: true })
        .select('branchId name description category price durationMinutes currency eligibleStaff image imageUrl photoUrl includedServices packageOfferTag')
        .limit(2000)
        .lean(),

      User.find({ branchId: { $in: branchIds }, isActive: { $ne: false } })
        .select('branchId name avatar photoUrl role bio title rating')
        .limit(1000)
        .lean(),

      Slot.find({
        branchId: { $in: branchIds },
        date,
        status: 'AVAILABLE'
      })
        .populate('staffId', 'name avatar photoUrl')
        .select('branchId staffId date startTime endTime status')
        .sort({ startTime: 1 })
        .limit(3000)
        .lean()
    ])

    const servicesWithDisplay = services.map((s) => ({
      ...s,
      priceDisplay: `₹${(s.price / 100).toFixed(0)}`
    }))

    // Group slots by staff/specialist
    const slotsBySpecialist = availableSlots.reduce((acc, slot) => {
      const staffId = slot.staffId?._id?.toString() || 'unassigned'
      const staffName = slot.staffId?.name || 'Specialist'
      if (!acc[staffId]) {
        acc[staffId] = {
          staffId,
          staffName,
          slots: []
        }
      }
      acc[staffId].slots.push({
        slotId: slot._id,
        branchId: slot.branchId,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: slot.status
      })
      return acc
    }, {})

    // Combine branches with their salons, services, and staff
    // Calculate lowest service price for each branch and salon
    const minPriceByBranch = {}
    const minPriceBySalon = {}

    services.forEach((s) => {
      if (typeof s.price === 'number' && s.price > 0 && s.branchId) {
        const bId = s.branchId.toString()
        if (!minPriceByBranch[bId] || s.price < minPriceByBranch[bId]) {
          minPriceByBranch[bId] = s.price
        }
      }
    })

    const branchesBySalon = {}
    branches.forEach((b) => {
      const bId = b._id.toString()
      const sId = b.salonId ? (b.salonId._id || b.salonId).toString() : null
      if (sId) {
        if (!branchesBySalon[sId]) branchesBySalon[sId] = []
        branchesBySalon[sId].push(b)
      }
      const bMin = minPriceByBranch[bId]
      if (sId && bMin) {
        if (!minPriceBySalon[sId] || bMin < minPriceBySalon[sId]) {
          minPriceBySalon[sId] = bMin
        }
      }
    })

    const salonsWithDetails = salons.map((s) => {
      const sid = s._id.toString()
      const minPaise = minPriceBySalon[sid]
      const startingPrice = minPaise ? Math.round(minPaise / 100) : null
      const ratingInfo = resolveSalonRating(s, ratingMap)
      return {
        ...s,
        rating: ratingInfo,
        totalReviews: ratingInfo.totalReviews,
        reviewsCount: ratingInfo.totalReviews,
        branches: branchesBySalon[sid] || [],
        minServicePrice: startingPrice,
        startingPrice: startingPrice
      }
    })

    const responseData = {
      salons: salonsWithDetails,
      branches,
      services: servicesWithDisplay,
      staff: staffMembers,
      slotsBySpecialist: Object.values(slotsBySpecialist),
      fetchedAt: new Date().toISOString()
    }

    // Save to Redis cache for 5 minutes (300s)
    await setCache(cacheKey, responseData, 300)

    res.status(200).json({
      success: true,
      cached: false,
      data: responseData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/salons
// public — search by name, city
// ================================
const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

const browseSalons = async (req, res, next) => {
  try {
    const { search, city, category } = req.query
    const userLat = parseFloat(req.query.lat)
    const userLng = parseFloat(req.query.lng)
    const hasCoords = Number.isFinite(userLat) && Number.isFinite(userLng)
    const { page, limit, skip } = parsePagination(req.query, 10, 100)
    const cacheCity = typeof city === 'string' ? city.split(',')[0].trim().toLowerCase().slice(0, 64) : null
    const safeSearch = clampQueryStr(search, 64).toLowerCase()
    const safeCategory = clampQueryStr(category, 64).toLowerCase()
    const cacheKey = `salons:list:${safeSearch || 'all'}:${cacheCity || 'all'}:${safeCategory || 'all'}:${page}:${limit}`

    const attachDistanceAndSort = (baseData) => {
      const list = (baseData?.salons || []).map((s) => {
        if (!hasCoords) return s
        let minKm = Infinity
        for (const b of s.branches || []) {
          const coords = b?.address?.coordinates
          const bLat = Number(coords?.lat ?? coords?.latitude)
          const bLng = Number(coords?.lng ?? coords?.longitude)
          if (Number.isFinite(bLat) && Number.isFinite(bLng)) {
            const km = haversineKm(userLat, userLng, bLat, bLng)
            if (km < minKm) minKm = km
          }
        }
        return {
          ...s,
          distance: Number.isFinite(minKm) ? Math.round(minKm * 100) / 100 : null,
        }
      })

      if (hasCoords) {
        list.sort((a, b) => {
          const ratingA = a.rating?.avgScore || 0
          const ratingB = b.rating?.avgScore || 0
          if (ratingB !== ratingA) return ratingB - ratingA
          const reviewsA = a.totalReviews || 0
          const reviewsB = b.totalReviews || 0
          if (reviewsB !== reviewsA) return reviewsB - reviewsA
          const distA = typeof a.distance === 'number' ? a.distance : Infinity
          const distB = typeof b.distance === 'number' ? b.distance : Infinity
          if (distA !== distB) return distA - distB
          const priceA = typeof a.startingPrice === 'number' ? a.startingPrice : Infinity
          const priceB = typeof b.startingPrice === 'number' ? b.startingPrice : Infinity
          return priceA - priceB
        })
      }

      return { ...baseData, salons: list }
    }

    const cached = await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: attachDistanceAndSort(cached) })
    }

    const filter = { isActive: true, deactivatedByAdmin: { $ne: true } }

    const trimmedSearch = clampQueryStr(search, 64)
    const isCodeSearch = Boolean(trimmedSearch && /^HX-[A-Z0-9-]+$/i.test(trimmedSearch))
    const looksLikeCode = Boolean(trimmedSearch && (/^HX/i.test(trimmedSearch) || /\d/.test(trimmedSearch)))
    let searchRegex = null

    if (trimmedSearch) {
      const sanitized = trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      searchRegex = new RegExp(sanitized, 'i')
    }

    let salonIdsInCity = null
    let catSalonIds = null

    const effectiveCity = isCodeSearch ? null : cacheCity

    const cityPromise = effectiveCity
      ? Branch.find({ ...createCityQuery(effectiveCity), isActive: true }).select('salonId').lean()
      : Promise.resolve(null)

    const codeMatchPromise = (searchRegex && looksLikeCode)
      ? Promise.all([
          Branch.find({
            isActive: true,
            $or: [{ branchCode: searchRegex }, { ownerCode: searchRegex }]
          })
            .select('salonId')
            .lean(),
          User.find({ ownerCode: searchRegex }).select('_id').lean()
        ])
      : Promise.resolve([[], []])

    const serviceSearchPromise = (searchRegex && !isCodeSearch)
      ? Service.find({ name: searchRegex, isActive: true })
          .select('branchId')
          .lean()
          .then(async (svcs) => {
            const bIds = [...new Set(svcs.map((s) => s.branchId?.toString()).filter(Boolean))]
            if (bIds.length === 0) return []
            const bDocs = await Branch.find({ _id: { $in: bIds }, isActive: true }).select('salonId').lean()
            return [...new Set(bDocs.map((b) => b.salonId.toString()))]
          })
      : Promise.resolve([])

    const categoryStr = clampQueryStr(category, 64)
    const categoryPromise = (categoryStr && categoryStr.toLowerCase() !== 'all')
      ? (async () => {
          const sanitizedCategory = categoryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          const catServices = await Service.find({
            category: { $regex: new RegExp(`^${sanitizedCategory}$`, 'i') },
            isActive: true
          }).select('branchId').lean()

          const branchIds = [...new Set(catServices.map((s) => s.branchId.toString()))]
          if (branchIds.length === 0) return []

          const catBranches = await Branch.find({
            _id: { $in: branchIds },
            isActive: true
          }).select('salonId').lean()

          return [...new Set(catBranches.map((b) => b.salonId.toString()))]
        })()
      : Promise.resolve(null)

    const [cityBranches, categorySalonIds, [codeBranches, codeOwners], serviceMatchedSalonIds] = await Promise.all([
      cityPromise,
      categoryPromise,
      codeMatchPromise,
      serviceSearchPromise
    ])

    if (searchRegex) {
      const codeSalonIds = [...new Set(codeBranches.map((b) => b.salonId.toString()))]
      const combinedSalonIds = [...new Set([...codeSalonIds, ...serviceMatchedSalonIds])]
      const codeOwnerIds = codeOwners.map((u) => u._id)
      const orClauses = [{ name: searchRegex }]
      if (combinedSalonIds.length > 0) orClauses.push({ _id: { $in: combinedSalonIds } })
      if (codeOwnerIds.length > 0) orClauses.push({ owner: { $in: codeOwnerIds } })
      filter.$or = orClauses
    }

    if (cityBranches) {
      salonIdsInCity = cityBranches.map((b) => b.salonId.toString())
      if (salonIdsInCity.length === 0) {
        const emptyResult = { salons: [], total: 0, page: parseInt(page), totalPages: 0, hasMore: false }
        setCache(cacheKey, emptyResult, 300).catch(() => {})
        return res.status(200).json({
          success: true,
          cached: false,
          data: emptyResult
        })
      }
      filter._id = { $in: salonIdsInCity }
    }

    if (categorySalonIds) {
      catSalonIds = categorySalonIds
      if (salonIdsInCity) {
        catSalonIds = catSalonIds.filter((id) => salonIdsInCity.includes(id))
      }

      if (catSalonIds.length === 0) {
        const emptyResult = { salons: [], total: 0, page: parseInt(page), totalPages: 0, hasMore: false }
        setCache(cacheKey, emptyResult, 300).catch(() => {})
        return res.status(200).json({
          success: true,
          cached: false,
          data: emptyResult
        })
      }
      filter._id = { $in: catSalonIds }
    }

    const branchFilter = { isActive: true }
    if (filter._id) branchFilter.salonId = filter._id
    if (effectiveCity) Object.assign(branchFilter, createCityQuery(effectiveCity))

    const [salons, total, branches] = await Promise.all([
      Salon.find(filter)
        .populate('owner', 'name ownerCode')
        .select('publicId name description contactEmail contactPhone logo coverImage images rating')
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Salon.countDocuments(filter),
      Branch.find(branchFilter)
        .select('salonId name branchCode ownerCode address.city address.street address.coordinates')
        .limit(500)
        .lean()
    ])

    const salonIds = salons.map((s) => s._id)
    const branchIds = branches.map((branch) => branch._id)

    const [ratingMap, lowestServicePrices] = await Promise.all([
      getRatingsMapForSalons(salonIds),
      branchIds.length
        ? Service.aggregate([
            { $match: { branchId: { $in: branchIds }, isActive: true } },
            { $group: { _id: '$branchId', minPrice: { $min: '$price' } } }
          ])
        : Promise.resolve([])
    ])

    const branchCountMap = {}
    const branchesBySalon = {}
    branches.forEach((b) => {
      const sid = b.salonId.toString()
      branchCountMap[sid] = (branchCountMap[sid] || 0) + 1
      if (!branchesBySalon[sid]) branchesBySalon[sid] = []
      branchesBySalon[sid].push(b)
    })

    const branchToSalonMap = Object.fromEntries(branches.map((branch) => [branch._id.toString(), branch.salonId.toString()]))
    const minPriceBySalon = {}
    lowestServicePrices.forEach(({ _id, minPrice }) => {
      const salonId = branchToSalonMap[_id.toString()]
      if (salonId && (minPriceBySalon[salonId] === undefined || minPrice < minPriceBySalon[salonId])) {
        minPriceBySalon[salonId] = minPrice
      }
    })

    const salonsWithBranches = salons.map((s) => {
      const sid = s._id.toString()
      const minPaise = minPriceBySalon[sid]
      const startingPrice = minPaise ? Math.round(minPaise / 100) : null
      const ratingInfo = resolveSalonRating(s, ratingMap)
      const salonBranches = branchesBySalon[sid] || []

      return {
        ...s,
        rating: ratingInfo,
        totalReviews: ratingInfo.totalReviews,
        reviewsCount: ratingInfo.totalReviews,
        branchCount: branchCountMap[sid] || 0,
        branches: salonBranches,
        minServicePrice: startingPrice,
        startingPrice: startingPrice,
      }
    })

    salonsWithBranches.sort((a, b) => {
      const ratingA = a.rating?.avgScore || 0
      const ratingB = b.rating?.avgScore || 0
      if (ratingB !== ratingA) return ratingB - ratingA

      const reviewsA = a.totalReviews || 0
      const reviewsB = b.totalReviews || 0
      if (reviewsB !== reviewsA) return reviewsB - reviewsA

      const priceA = typeof a.startingPrice === 'number' ? a.startingPrice : Infinity
      const priceB = typeof b.startingPrice === 'number' ? b.startingPrice : Infinity
      return priceA - priceB
    })

    const resultData = {
      salons: salonsWithBranches,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    }

    setCache(cacheKey, resultData, 300).catch(() => {})

    res.status(200).json({
      success: true,
      cached: false,
      data: attachDistanceAndSort(resultData)
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/salons/:salonId
// public — single salon details with all branches
// ================================
const getSalonPublic = async (req, res, next) => {
  try {
    const { salonId } = req.params
    const cacheKey = `salon:detail:${salonId}`
    let hasValidAuth = false
    const authHeader = req.headers.authorization
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      try {
        hasValidAuth = Boolean(verifyAccessToken(authHeader.slice(7)))
      } catch (_err) {
        hasValidAuth = false
      }
    }
    const shouldBypassCache = req.query.fresh === '1' && hasValidAuth

    // React Native can attach conditional request headers from an older detail
    // response. A share refresh needs an actual JSON body (including a newly
    // backfilled publicId), never a body-less 304 response.
    if (shouldBypassCache) {
      delete req.headers['if-none-match']
      delete req.headers['if-modified-since']
      res.set('Cache-Control', 'no-store')
    }

    const cached = shouldBypassCache ? null : await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached })
    }

    const normalizedSalonId = String(salonId || '').trim().toUpperCase()
    const isPublicId = /^SAL-\d{1,12}$/.test(normalizedSalonId)
    const isObjectId = mongoose.Types.ObjectId.isValid(salonId)
    if (!isPublicId && !isObjectId) {
      return next(new AppError('Salon not found', 404))
    }

    const salon = await Salon.findOne({
      ...(isPublicId ? { publicId: normalizedSalonId } : { _id: salonId }),
      isActive: true,
      deactivatedByAdmin: { $ne: true },
    })
      .select('publicId name description contactEmail contactPhone logo coverImage images rating')
      .lean()

    if (!salon) {
      return next(new AppError('Salon not found', 404))
    }

    const ratingMap = await getRatingsMapForSalons([salon._id])
    const ratingInfo = resolveSalonRating(salon, ratingMap)

    const branches = await Branch.find({ salonId: salon._id, isActive: true, deactivatedByAdmin: { $ne: true } })
      .select('name address contactPhone contactEmail workingHours slotDurationMinutes')
      .lean()

    const resultData = {
      salon: {
        ...salon,
        rating: ratingInfo,
        totalReviews: ratingInfo.totalReviews,
        reviewsCount: ratingInfo.totalReviews,
        branches
      }
    }

    await setCache(cacheKey, resultData, 300)

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches
// public — browse branches directly
// ================================
const browseBranches = async (req, res, next) => {
  try {
    const { city, category, date, search } = req.query
    const { page, limit, skip } = parsePagination(req.query, 10, 100)
    const cacheCity = typeof city === 'string' ? city.split(',')[0].trim().toLowerCase().slice(0, 64) : null
    const safeCategory = clampQueryStr(category, 64)
    const safeSearch = clampQueryStr(search, 64)
    const safeDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
    const cacheKey = `branches:list:${cacheCity || 'all'}:${safeCategory.toLowerCase() || 'all'}:${safeDate || 'all'}:${safeSearch.toLowerCase() || 'all'}:${page}:${limit}`

    const cached = await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached })
    }

    const filter = { isActive: true, deactivatedByAdmin: { $ne: true } }

    if (cacheCity) {
      Object.assign(filter, createCityQuery(cacheCity))
    }

    if (safeSearch) {
      const sanitized = safeSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      filter.name = { $regex: new RegExp(sanitized, 'i') }
    }

    const categoryPromise = safeCategory
      ? Service.find({ category: safeCategory, isActive: true }).select('branchId').lean()
      : Promise.resolve([])

    const datePromise = safeDate
      ? Slot.find({ date: safeDate, status: 'AVAILABLE' }).distinct('branchId')
      : Promise.resolve([])

    const [catServices, branchesWithSlots] = await Promise.all([categoryPromise, datePromise])

    if (catServices.length > 0) {
      const branchIds = catServices.map((s) => s.branchId.toString())
      filter._id = filter._id ? { $in: filter._id.$in.filter((id) => branchIds.includes(id.toString())) } : { $in: branchIds }
    }

    if (branchesWithSlots.length > 0) {
      const withSlots = branchesWithSlots.map((id) => id.toString())
      filter._id = filter._id
        ? { $in: filter._id.$in.filter((id) => withSlots.includes(id.toString())) }
        : { $in: withSlots }
    }

    const [branches, total] = await Promise.all([
      Branch.find(filter)
        .populate('salonId', 'name logo')
        .populate('managerId', 'name')
        .select('name address contactPhone contactEmail workingHours slotDurationMinutes salonId managerId')
        .skip(skip)
        .limit(limit)
        .lean(),
      Branch.countDocuments(filter)
    ])

    const branchIds = branches.map((b) => b._id)
    const serviceSummary = await Service.aggregate([
      {
        $match: {
          branchId: { $in: branchIds },
          isActive: true
        }
      },
      {
        $group: {
          _id: '$branchId',
          totalServices: { $sum: 1 },
          categories: { $addToSet: '$category' },
          minPrice: { $min: '$price' },
          maxPrice: { $max: '$price' }
        }
      }
    ])

    const serviceMap = {}
    serviceSummary.forEach((s) => {
      serviceMap[s._id.toString()] = {
        totalServices: s.totalServices,
        categories: s.categories,
        priceRange: {
          min: `₹${(s.minPrice / 100).toFixed(0)}`,
          max: `₹${(s.maxPrice / 100).toFixed(0)}`
        }
      }
    })

    const branchesWithDetails = branches.map((b) => ({
      ...b,
      services: serviceMap[b._id.toString()] || {
        totalServices: 0,
        categories: [],
        priceRange: null
      }
    }))

    const resultData = {
      branches: branchesWithDetails,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    }

    await setCache(cacheKey, resultData, 180)

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches/:branchId
// public — single branch details
// ================================
const getBranchPublic = async (req, res, next) => {
  try {
    const { branchId } = req.params
    const cacheKey = `branch:detail:${branchId}`

    const cached = await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached })
    }

    const branch = await Branch.findOne({ _id: branchId, isActive: true, deactivatedByAdmin: { $ne: true } })
      .populate('salonId', 'name logo description')
      .populate('managerId', 'name')
      .lean()

    if (!branch) {
      return next(new AppError('Branch not found', 404))
    }

    const isOpen = isBranchOpen(branch)

    const services = await Service.find({ branchId, isActive: true })
      .select('name description category price durationMinutes currency image imageUrl photoUrl includedServices packageOfferTag')
      .lean()

    const servicesByCategory = services.reduce((acc, service) => {
      if (!acc[service.category]) acc[service.category] = []
      acc[service.category].push({
        ...service,
        priceDisplay: `₹${(service.price / 100).toFixed(2)}`
      })
      return acc
    }, {})

    const resultData = {
      branch: {
        ...branch,
        isOpen,
        servicesByCategory
      }
    }

    // Load open salon's services into Redis
    if (isOpen) {
      await setCache(cacheKey, resultData, 600)
    } else {
      await delCache(cacheKey)
    }

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches/:branchId/slots
// public — available slots for a branch on a date
// ================================
const getBranchSlotsPublic = async (req, res, next) => {
  try {
    const { branchId } = req.params
    const { date, serviceId, staffId } = req.query

    if (!date) {
      return next(new AppError('Date is required. Use ?date=YYYY-MM-DD', 400))
    }

    if (dayjs(date).isBefore(dayjs().startOf('day'))) {
      return next(new AppError('Cannot browse slots in the past', 400))
    }

    const cacheKey = `branch:slots:${branchId}:${date}:${staffId || 'all'}:${serviceId || 'all'}`
    const cached = await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached })
    }

const filter = {
      branchId,
      date,
      status: "AVAILABLE",
    }

    const isStaffValid = staffId && staffId !== "any" && mongoose.Types.ObjectId.isValid(staffId);
    if (isStaffValid) {
      filter.staffId = staffId;
    }

    const isServiceValid = serviceId && mongoose.Types.ObjectId.isValid(serviceId);
    if (isServiceValid) {
      const service = await Service.findById(serviceId).lean();
      if (!service) {
        return next(new AppError('Service not found', 404));
      }

      if (service.eligibleStaff && service.eligibleStaff.length > 0) {
        if (isStaffValid) {
          if (!service.eligibleStaff.map((id) => id.toString()).includes(staffId.toString())) {
            return res.status(200).json({
              success: true,
              data: { date, branchId, availability: [] }
            });
          }
        } else {
          filter.staffId = { $in: service.eligibleStaff };
        }
      }
    }

    const slots = await Slot.find(filter)
      .populate('staffId', 'name')
      .select('staffId date startTime endTime status')
      .sort({ startTime: 1 })
      .lean()

    const now = dayjs()
    const isToday = dayjs(date).isSame(now, 'day')

    const slotsByStaff = slots.reduce((acc, slot) => {
      if (isToday) {
        const slotTime = dayjs(`${slot.date} ${slot.startTime}`)
        if (!slotTime.isAfter(now)) return acc
      }

      const staffName = slot.staffId?.name || 'Unknown'
      const staffId = slot.staffId?._id?.toString()

      if (!acc[staffId]) {
        acc[staffId] = {
          staffId,
          staffName,
          slots: []
        }
      }

      acc[staffId].slots.push({
        slotId: slot._id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status: slot.status || 'AVAILABLE'
      })

      return acc
    }, {})

    const resultData = {
      date,
      branchId,
      availability: Object.values(slotsByStaff)
    }

    // Short TTL for slots (60s)
    await setCache(cacheKey, resultData, 60)

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches/:branchId/services
// ================================
const getBranchServicesPublic = async (req, res, next) => {
  try {
    const { branchId } = req.params
    const { category } = req.query
    const cacheKey = `branch:services:${branchId}:${category || 'all'}`

    // 1. Verify branch active status and operating hours
    const branch = await Branch.findOne({ _id: branchId, isActive: true, deactivatedByAdmin: { $ne: true } })
      .select('name workingHours isActive deactivatedByAdmin')
      .lean()

    if (!branch) {
      return next(new AppError('Branch not found or inactive', 404))
    }

    const isOpen = isBranchOpen(branch)

    // If salon is OPEN: return from Redis cache if available
    if (isOpen) {
      const cached = await getCache(cacheKey)
      if (cached) {
        return res.status(200).json({ success: true, cached: true, data: cached })
      }
    } else {
      // Evict any existing Redis cache for closed salon
      await delCache(cacheKey)
    }

    const filter = { branchId, isActive: true }
    if (category) filter.category = category

    const services = await Service.find(filter)
      .select('name description category price durationMinutes currency image imageUrl photoUrl includedServices packageOfferTag')
      .lean()

    const servicesWithDisplay = services.map((s) => ({
      ...s,
      priceDisplay: `₹${(s.price / 100).toFixed(2)}`
    }))

    const resultData = { services: servicesWithDisplay, isOpen }

    // Load open salon's services into Redis
    if (isOpen) {
      await setCache(cacheKey, resultData, 600)
    }

    res.status(200).json({
      success: true,
      cached: isOpen,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches/:branchId/staff
// ================================
const getBranchStaffPublic = async (req, res, next) => {
  try {
    const { branchId } = req.params
    const cacheKey = `branch:staff:${branchId}`

    const cached = await getCache(cacheKey)
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached })
    }

    const staff = await User.find({ branchId, isActive: { $ne: false } })
      .select('name avatar photoUrl role bio title rating')
      .lean()

    const resultData = { staff }

    await setCache(cacheKey, resultData, 300)

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    })
  } catch (error) {
    next(error)
  }
}

// ================================
// GET /api/v1/browse/branches/:branchId/reviews
// ================================
const getBranchReviewsPublic = async (req, res, next) => {
  try {
    const { branchId } = req.params;
    const cacheKey = `branch:reviews:${branchId}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached });
    }

    const branch = await Branch.findById(branchId).lean();
    const salonId = branch ? branch.salonId : null;

    const matchOr = [
      { branchId },
      { branchId: branchId.toString() }
    ];
    if (mongoose.Types.ObjectId.isValid(branchId)) {
      matchOr.push({ branchId: new mongoose.Types.ObjectId(branchId) });
    }
    if (salonId) {
      matchOr.push({ salonId }, { salonId: salonId.toString() });
      if (mongoose.Types.ObjectId.isValid(salonId)) {
        matchOr.push({ salonId: new mongoose.Types.ObjectId(salonId) });
      }
    }

    const appointments = await Appointment.find({
      $or: matchOr,
      'rating.score': { $ne: null }
    })
      .populate('customerId', 'name avatar')
      .populate('serviceId', 'name')
      .sort({ 'rating.ratedAt': -1 })
      .limit(30);

    const reviews = appointments.map((appt) => ({
      _id: appt._id,
      customerName: appt.customerId?.name || 'Verified Client',
      customerAvatar: appt.customerId?.avatar || null,
      serviceName: appt.serviceId?.name || 'Service',
      score: appt.rating.score,
      comment: appt.rating.review,
      ratedAt: appt.rating.ratedAt,
    }));

    const resultData = { reviews };
    await setCache(cacheKey, resultData, 300);

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    });
  } catch (error) {
    next(error);
  }
};

// ================================
// GET /api/v1/browse/salons/:salonId/reviews
// ================================
const getSalonReviewsPublic = async (req, res, next) => {
  try {
    const { salonId } = req.params;
    const cacheKey = `salon:reviews:${salonId}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({ success: true, cached: true, data: cached });
    }

    const branches = await Branch.find({ salonId }).select('_id').lean();
    const branchIds = branches.map((b) => b._id);

    const matchOr = [
      { salonId },
      { salonId: salonId.toString() }
    ];
    if (mongoose.Types.ObjectId.isValid(salonId)) {
      matchOr.push({ salonId: new mongoose.Types.ObjectId(salonId) });
    }
    if (branchIds.length > 0) {
      matchOr.push({ branchId: { $in: branchIds } });
    }

    const appointments = await Appointment.find({
      $or: matchOr,
      'rating.score': { $ne: null }
    })
      .populate('customerId', 'name avatar')
      .populate('serviceId', 'name')
      .sort({ 'rating.ratedAt': -1 })
      .limit(30);

    const reviews = appointments.map((appt) => ({
      _id: appt._id,
      customerName: appt.customerId?.name || 'Verified Client',
      customerAvatar: appt.customerId?.avatar || null,
      serviceName: appt.serviceId?.name || 'Service',
      score: appt.rating.score,
      comment: appt.rating.review,
      ratedAt: appt.rating.ratedAt,
    }));

    const resultData = { reviews };
    await setCache(cacheKey, resultData, 300);

    res.status(200).json({
      success: true,
      cached: false,
      data: resultData
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInitialLoad,
  browseSalons,
  getSalonPublic,
  browseBranches,
  getBranchPublic,
  getBranchSlotsPublic,
  getBranchServicesPublic,
  getBranchStaffPublic,
  getBranchReviewsPublic,
  getSalonReviewsPublic,
}
