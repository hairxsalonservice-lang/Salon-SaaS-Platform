import { shareSalon as openShareSheet } from "./shareService";

const PUBLIC_SALON_ID = /^SAL-\d{1,12}$/;
const DEFAULT_SHARE_BASE_URL = "https://hairxsalon.com";

const getShareBaseUrl = () => {
  const configured = String(process.env.EXPO_PUBLIC_SHARE_BASE_URL || DEFAULT_SHARE_BASE_URL).trim();
  return configured.replace(/\/+$/, "");
};

export const getSalonPublicId = (salon) => {
  const publicId = String(salon?.publicId || "").trim().toUpperCase();
  return PUBLIC_SALON_ID.test(publicId) ? publicId : null;
};

export const buildSalonShareUrl = (salon) => {
  const publicId = getSalonPublicId(salon);
  return publicId ? `${getShareBaseUrl()}/salon/${encodeURIComponent(publicId)}` : null;
};

export const createSalonSharePayload = ({ salon, address, rating, reviewCount, imageUrl }) => {
  const publicUrl = buildSalonShareUrl(salon);
  const fallbackId = salon?._id || salon?.id;
  const url = publicUrl || (fallbackId ? `${getShareBaseUrl()}/salon/${encodeURIComponent(String(fallbackId))}` : getShareBaseUrl());

  const salonName = salon?.name || "this salon";
  const ratingText = Number.isFinite(Number(rating)) && Number(rating) > 0
    ? `⭐ ${Number(rating).toFixed(1)}/5${Number(reviewCount) > 0 ? ` (${reviewCount} reviews)` : ""}`
    : null;
  const lines = [
    `Check out ${salonName}!`,
    address ? `📍 ${address}` : null,
    ratingText,
    "Explore services and book your appointment:",
    url,
  ].filter(Boolean);

  return { title: salonName, message: lines.join("\n\n"), url, imageUrl: imageUrl || null };
};

export async function shareSalonProfile(details) {
  const payload = createSalonSharePayload(details);
  await openShareSheet(payload);
  return payload;
}
