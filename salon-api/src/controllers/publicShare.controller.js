const mongoose = require("mongoose");
const Salon = require("../models/salon.model");
const Branch = require("../models/branch.model");
const Service = require("../models/service.model");
const Appointment = require("../models/appointment.model");

const PUBLIC_SALON_ID = /^SAL-\d{1,12}$/;
const SHA256_FINGERPRINT = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;

const escapeHtml = (value = "") => String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const normalizeBaseUrl = (value) => {
  const fallback = "https://hairxsalon.com";
  const candidate = String(value || fallback).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return fallback;
    }
    return parsed.origin;
  } catch (_) {
    return fallback;
  }
};

const getShareBaseUrl = () => normalizeBaseUrl(process.env.PUBLIC_SHARE_BASE_URL);

const getRequestShareBaseUrl = (req) => {
  // A production share URL must be explicitly configured so crawlers, App Links,
  // and canonical metadata always agree on one HTTPS domain. In development,
  // deriving localhost makes the fallback image and landing page testable without
  // requiring a public domain.
  if (process.env.PUBLIC_SHARE_BASE_URL) return getShareBaseUrl();
  if (process.env.NODE_ENV !== "production" && req?.get("host")) {
    return `${req.protocol}://${req.get("host")}`;
  }
  return getShareBaseUrl();
};

const isPublicHttpsUrl = (value) => {
  try {
    return new URL(String(value)).protocol === "https:";
  } catch (_) {
    return false;
  }
};

const formatAddress = (address = {}) => [
  address.street,
  address.city,
  address.state,
  address.pincode,
  address.country,
].filter(Boolean).join(", ");

const getPublicSalonId = (value) => String(value || "").trim().toUpperCase();

async function getPublicSalon(publicId) {
  const salon = await Salon.findOne({
    publicId,
    isActive: true,
    deactivatedByAdmin: { $ne: true },
  })
    .select("publicId name description logo coverImage images")
    .lean();

  if (!salon) return null;

  const branches = await Branch.find({
    salonId: salon._id,
    isActive: true,
    deactivatedByAdmin: { $ne: true },
  })
    .select("name address")
    .lean();

  const branchIds = branches.map((branch) => branch._id);
  const [ratingRows, services] = await Promise.all([
    Appointment.aggregate([
      {
        $match: {
          $or: [
            { salonId: salon._id },
            ...(branchIds.length ? [{ branchId: { $in: branchIds } }] : []),
          ],
          "rating.score": { $gt: 0 },
        },
      },
      { $group: { _id: null, average: { $avg: "$rating.score" }, count: { $sum: 1 } } },
    ]),
    branchIds.length
      ? Service.find({ branchId: { $in: branchIds }, isActive: true })
        .select("name description price currency")
        .sort({ price: 1, name: 1 })
        .limit(12)
        .lean()
      : [],
  ]);

  const rating = ratingRows[0]
    ? { average: Math.round(ratingRows[0].average * 10) / 10, count: ratingRows[0].count }
    : { average: null, count: 0 };

  return { salon, branches, services, rating };
}

function renderSalonPage({ salon, branches, services, rating }, baseUrl = getShareBaseUrl()) {
  const canonicalUrl = `${baseUrl}/salon/${encodeURIComponent(salon.publicId)}`;
  const fallbackImage = `${baseUrl}/share-assets/salon-fallback.png`;
  const sourceImage = salon.coverImage || salon.images?.find(Boolean) || salon.logo;
  const imageUrl = isPublicHttpsUrl(sourceImage) ? sourceImage : fallbackImage;
  const primaryAddress = formatAddress(branches[0]?.address);
  const description = salon.description || "Discover services and book an appointment with HairX.";
  const ratingText = rating.average ? `Rating ${rating.average}/5` : "New on HairX";
  const ogDescription = [primaryAddress, ratingText].filter(Boolean).join(" | ");
  const appLink = `hairx://salon/${encodeURIComponent(salon.publicId)}`;
  const androidStoreUrl = process.env.PLAY_STORE_URL;
  const iosStoreUrl = process.env.APP_STORE_URL;
  const serviceMarkup = services.length
    ? services.map((service) => `<li><span>${escapeHtml(service.name)}</span><strong>${escapeHtml(service.currency || "INR")} ${(Number(service.price || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></li>`).join("")
    : "<li><span>Services are available in the HairX app.</span></li>";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(salon.name)} | HairX</title>
  <meta name="description" content="${escapeHtml(ogDescription || description)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(salon.name)}" />
  <meta property="og:description" content="${escapeHtml(ogDescription || description)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:alt" content="${escapeHtml(`${salon.name} salon`)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="HairX" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(salon.name)}" />
  <meta name="twitter:description" content="${escapeHtml(ogDescription || description)}" />
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
  <style>
    :root { color-scheme: light; font-family: Inter, system-ui, sans-serif; background: #faf8f7; color: #201a1d; }
    * { box-sizing: border-box; } body { margin: 0; } main { max-width: 680px; margin: auto; padding: 24px 16px 48px; }
    .card { overflow: hidden; border-radius: 24px; background: #fff; box-shadow: 0 10px 32px rgba(32,26,29,.1); }
    img { display: block; width: 100%; height: 280px; object-fit: cover; background: #eee; } .content { padding: 24px; }
    h1 { margin: 0 0 8px; font-size: clamp(26px, 7vw, 38px); line-height: 1.1; } p { color: #61585d; line-height: 1.55; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; } .pill { background: #f5edf0; border-radius: 999px; padding: 8px 12px; font-size: 14px; }
    h2 { margin-top: 28px; font-size: 18px; } ul { list-style: none; padding: 0; margin: 0; } li { display: flex; justify-content: space-between; gap: 16px; padding: 13px 0; border-bottom: 1px solid #eee7e9; }
    .actions { display: grid; gap: 10px; margin-top: 26px; } .button { display: block; padding: 14px 18px; border-radius: 12px; background: #702d4f; color: #fff; text-align: center; text-decoration: none; font-weight: 700; }
    .button.secondary { background: #f5edf0; color: #702d4f; } .brand { margin: 20px 0 0; text-align: center; font-weight: 800; letter-spacing: .06em; color: #702d4f; }
  </style>
</head>
<body><main><article class="card">
  <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(`${salon.name} cover image`)}" />
  <div class="content"><h1>${escapeHtml(salon.name)}</h1>
    <div class="meta">${primaryAddress ? `<span class="pill">📍 ${escapeHtml(primaryAddress)}</span>` : ""}${rating.average ? `<span class="pill">⭐ ${escapeHtml(rating.average)}/5${rating.count ? ` (${escapeHtml(rating.count)} reviews)` : ""}</span>` : ""}</div>
    <p>${escapeHtml(description)}</p><h2>Popular services</h2><ul>${serviceMarkup}</ul>
    <div class="actions"><a class="button" href="${escapeHtml(appLink)}">Open in HairX</a>${androidStoreUrl ? `<a class="button secondary" href="${escapeHtml(androidStoreUrl)}">Get it on Google Play</a>` : ""}${iosStoreUrl ? `<a class="button secondary" href="${escapeHtml(iosStoreUrl)}">Download on the App Store</a>` : ""}</div>
  </div>
</article><p class="brand">HAIRX</p></main></body></html>`;
}

const renderPublicSalon = async (req, res, next) => {
  try {
    const publicId = getPublicSalonId(req.params.salonId);
    if (!PUBLIC_SALON_ID.test(publicId)) {
      return res.status(404).type("html").send("<!doctype html><title>Salon not found</title><h1>Salon not found</h1>");
    }

    const detail = await getPublicSalon(publicId);
    if (!detail) {
      return res.status(404).type("html").send("<!doctype html><title>Salon not found</title><h1>Salon not found</h1>");
    }

    res.set({
      "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=60",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' https: data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    });
    return res.status(200).type("html").send(renderSalonPage(detail, getRequestShareBaseUrl(req)));
  } catch (error) {
    return next(error);
  }
};

const getAssetLinks = (req, res) => {
  const fingerprints = String(process.env.ANDROID_APP_LINKS_SHA256_CERT_FINGERPRINTS || "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => SHA256_FINGERPRINT.test(value));

  if (!fingerprints.length) {
    return res.status(503).json({ success: false, message: "Android App Links certificate fingerprints are not configured." });
  }

  return res.set("Cache-Control", "public, max-age=3600").json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: process.env.ANDROID_APP_PACKAGE || "com.hairxsalon.app",
      sha256_cert_fingerprints: fingerprints,
    },
  }]);
};

const getAppleAppSiteAssociation = (req, res) => {
  const appIdPrefix = String(process.env.IOS_APP_ID_PREFIX || "").trim();
  if (!/^[A-Z0-9]{10}$/i.test(appIdPrefix)) {
    return res.status(503).json({ success: false, message: "iOS App ID prefix is not configured." });
  }

  const bundleId = process.env.IOS_BUNDLE_IDENTIFIER || "com.hairxsalon.app";
  return res
    .set("Cache-Control", "public, max-age=3600")
    .type("application/json")
    .send({ applinks: { apps: [], details: [{ appID: `${appIdPrefix}.${bundleId}`, paths: ["/salon/*"] }] } });
};

module.exports = {
  PUBLIC_SALON_ID,
  escapeHtml,
  getShareBaseUrl,
  getRequestShareBaseUrl,
  renderSalonPage,
  renderPublicSalon,
  getAssetLinks,
  getAppleAppSiteAssociation,
};
