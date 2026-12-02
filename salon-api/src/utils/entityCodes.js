const crypto = require('crypto')
const Counter = require('../models/counter.model')

// Unambiguous uppercase alphanumeric alphabet (excludes 0, O, 1, I, L)
const ALPHANUMERIC_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const OWNER_CODE_PREFIX = 'HX-'
const OWNER_CODE_LEN = 4

function randomAlphaNum(length = OWNER_CODE_LEN) {
  const bytes = crypto.randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += ALPHANUMERIC_CHARS[bytes[i] % ALPHANUMERIC_CHARS.length]
  }
  return out
}

/**
 * Generate a unique random alphanumeric owner code (e.g. HX-7K9M).
 */
async function generateOwnerCode(UserModel) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate = `${OWNER_CODE_PREFIX}${randomAlphaNum(OWNER_CODE_LEN)}`
    const exists = await UserModel.exists({ ownerCode: candidate })
    if (!exists) return candidate
  }
  throw new Error('Failed to generate a unique ownerCode after 15 attempts')
}

/**
 * Atomically generate an interconnected branch code derived from its owner's ownerCode
 * (e.g. HX-7K9M-B01, HX-7K9M-B02).
 */
async function generateBranchCode(ownerCode, BranchModel) {
  if (!ownerCode) {
    throw new Error('ownerCode is required to generate branchCode')
  }
  const normalizedOwner = String(ownerCode).trim().toUpperCase()
  const counterKey = `branch_code_${normalizedOwner}`

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const counter = await Counter.findOneAndUpdate(
      { _id: counterKey },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    )
    const seqStr = String(counter.seq).padStart(2, '0')
    const candidate = `${normalizedOwner}-B${seqStr}`
    const exists = await BranchModel.exists({ branchCode: candidate })
    if (!exists) return candidate
  }
  throw new Error(`Failed to generate a unique branchCode for owner ${normalizedOwner}`)
}

/**
 * Idempotent backfill: assigns ownerCode to all existing owners and
 * interconnected ownerCode + branchCode to all existing branches.
 */
async function backfillEntityCodes() {
  const User = require('../models/user.model')
  const Role = require('../models/role.model')
  const Salon = require('../models/salon.model')
  const Branch = require('../models/branch.model')

  let ownersUpdated = 0
  let branchesUpdated = 0

  const ownerRoles = await Role.find({ name: /^owner$/i }).select('_id').lean()
  const ownerRoleIds = ownerRoles.map((r) => r._id)
  const salonOwnerIds = await Salon.distinct('owner')

  const ownerFilter = {
    $and: [
      {
        $or: [
          ...(ownerRoleIds.length ? [{ role: { $in: ownerRoleIds } }] : []),
          ...(salonOwnerIds.length ? [{ _id: { $in: salonOwnerIds } }] : []),
        ],
      },
      { $or: [{ ownerCode: { $exists: false } }, { ownerCode: null }, { ownerCode: '' }] },
    ],
  }

  const ownersWithoutCode =
    ownerRoleIds.length || salonOwnerIds.length
      ? await User.find(ownerFilter).sort({ _id: 1 })
      : []

  for (const owner of ownersWithoutCode) {
    owner.ownerCode = await generateOwnerCode(User)
    await owner.save()
    ownersUpdated += 1
  }

  const branchesWithoutCode = await Branch.find({
    $or: [
      { branchCode: { $exists: false } },
      { branchCode: null },
      { branchCode: '' },
      { ownerCode: { $exists: false } },
      { ownerCode: null },
      { ownerCode: '' },
    ],
  }).sort({ _id: 1 })

  for (const branch of branchesWithoutCode) {
    const salon = await Salon.findById(branch.salonId).select('owner').lean()
    if (!salon?.owner) continue

    let owner = await User.findById(salon.owner)
    if (!owner) continue

    if (!owner.ownerCode) {
      owner.ownerCode = await generateOwnerCode(User)
      await owner.save()
      ownersUpdated += 1
    }

    if (!branch.ownerCode) branch.ownerCode = owner.ownerCode
    if (!branch.branchCode) {
      branch.branchCode = await generateBranchCode(owner.ownerCode, Branch)
    }
    await branch.save()
    branchesUpdated += 1
  }

  if (ownersUpdated > 0 || branchesUpdated > 0) {
    console.log(`🏷️  Backfilled entity codes — owners: ${ownersUpdated}, branches: ${branchesUpdated}`)
  }

  return { ownersUpdated, branchesUpdated }
}

module.exports = {
  generateOwnerCode,
  generateBranchCode,
  backfillEntityCodes,
}
