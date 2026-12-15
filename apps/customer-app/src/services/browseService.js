// src/services/browseService.js
import { apiClient } from "./apiClient";
import { useLocationStore } from "../store/useLocationStore";
import { cleanCityName } from "./locationService";

const SERVICES_MEMORY_CACHE = new Map();
const SALON_MEMORY_CACHE = new Map();
const CITY_CATALOG_CACHE = new Map();

function safePathId(id, label = "ID") {
  const clean = String(id ?? "").trim();
  if (!clean || !/^[a-zA-Z0-9_-]{4,64}$/.test(clean)) {
    throw new Error(`Invalid ${label}`);
  }
  return encodeURIComponent(clean);
}

function normalizeCityKey(city) {
  return cleanCityName(city || "").trim().toLowerCase() || "all";
}

function resolveCityParam(params = {}) {
  const queryParams = { ...params };
  if (!queryParams.city) {
    try {
      const activeCity = useLocationStore.getState().selectedCity;
      if (activeCity) {
        queryParams.city = cleanCityName(activeCity);
      }
    } catch (e) {}
  }
  return queryParams;
}

export const browseService = {
  getInitialLoad: async (params = {}) => {
    const queryParams = resolveCityParam(params);
    const query = new URLSearchParams(queryParams).toString();
    const endpoint = `/browse/initial-load${query ? `?${query}` : ""}`;
    const res = await apiClient.get(endpoint);
    const data = res?.data;
    if (data && Array.isArray(data.salons)) {
      const key = normalizeCityKey(queryParams.city);
      const prev = CITY_CATALOG_CACHE.get(key) || {};
      CITY_CATALOG_CACHE.set(key, {
        ...prev,
        salons: data.salons,
        branches: Array.isArray(data.branches) ? data.branches : prev.branches || [],
        services: Array.isArray(data.services) ? data.services : prev.services || [],
      });
    }
    return res;
  },

  getBanners: async (params = {}) => {
    const { bypassCache, ...cityParams } = params;
    const queryParams = resolveCityParam(cityParams);
    const query = new URLSearchParams(queryParams).toString();
    const endpoint = `/banners${query ? `?${query}` : ""}`;
    return await apiClient.get(endpoint, { bypassCache });
  },

  trackBannerClick: async (bannerId) => {
    try {
      return await apiClient.post(`/banners/${bannerId}/click`);
    } catch (e) {}
  },

  getSalonOffers: async (salonId) => {
    if (!salonId) return { data: [] };
    return await apiClient.get(`/banners/salon/${safePathId(salonId, "salonId")}`, { bypassCache: true });
  },

  validateOffer: async ({ promoCode, offerId, salonId, totalAmount, serviceIds = [] }) => {
    return await apiClient.post("/banners/validate", {
      ...(promoCode ? { promoCode } : {}),
      ...(offerId ? { offerId } : {}),
      salonId,
      totalAmount,
      serviceIds,
    });
  },

  getSalons: async (params = {}) => {
    const { bypassCache, ...restParams } = params;
    const queryParams = resolveCityParam(restParams);
    const query = new URLSearchParams(queryParams).toString();
    const endpoint = `/browse/salons${query ? `?${query}` : ""}`;
    const res = await apiClient.get(endpoint, { bypassCache });
    if (!queryParams.search && !queryParams.category) {
      const list = res?.data?.salons || res?.salons || (Array.isArray(res?.data) ? res.data : null);
      if (Array.isArray(list)) {
        const key = normalizeCityKey(queryParams.city);
        const prev = CITY_CATALOG_CACHE.get(key) || {};
        CITY_CATALOG_CACHE.set(key, { ...prev, salons: list });
      }
    }
    return res;
  },

  filterCachedCitySalons: (city, query = "", category = null) => {
    const entry = CITY_CATALOG_CACHE.get(normalizeCityKey(city));
    if (!entry || !Array.isArray(entry.salons) || entry.salons.length === 0) return null;

    const q = String(query || "").trim().toLowerCase();
    const cat = category && category !== "all" ? String(category).trim().toLowerCase() : null;

    // Build salonId -> service names/categories lookup if initial-load services are cached
    const servicesBySalon = new Map();
    if (Array.isArray(entry.services) && Array.isArray(entry.branches)) {
      const branchToSalon = new Map();
      entry.branches.forEach((b) => {
        const bid = String(b._id || b.id || "");
        const sid = String(b.salonId?._id || b.salonId || "");
        if (bid && sid) branchToSalon.set(bid, sid);
      });
      entry.services.forEach((svc) => {
        const sid = branchToSalon.get(String(svc.branchId?._id || svc.branchId || ""));
        if (!sid) return;
        if (!servicesBySalon.has(sid)) servicesBySalon.set(sid, []);
        servicesBySalon.get(sid).push(svc);
      });
    }

    return entry.salons.filter((s) => {
      const sid = String(s._id || s.id || "");
      const svcs = servicesBySalon.get(sid) || [];
      if (cat && svcs.length > 0) {
        const hasCat = svcs.some((svc) => String(svc.category || "").toLowerCase() === cat);
        if (!hasCat) return false;
      }
      if (!q) return true;
      const nameMatch = String(s.name || "").toLowerCase().includes(q);
      const branchMatch = Array.isArray(s.branches) && s.branches.some(
        (b) =>
          String(b.name || "").toLowerCase().includes(q) ||
          String(b.branchCode || "").toLowerCase().includes(q) ||
          String(b.ownerCode || "").toLowerCase().includes(q) ||
          String(b.address?.city || "").toLowerCase().includes(q)
      );
      const serviceMatch = svcs.some((svc) => String(svc.name || "").toLowerCase().includes(q));
      return nameMatch || branchMatch || serviceMatch;
    });
  },

  getSalonById: async (salonId, { bypassCache = false } = {}) => {
    const safeId = safePathId(salonId, "salonId");
    const endpoint = `/browse/salons/${safeId}${bypassCache ? "?fresh=1" : ""}`;
    const res = await apiClient.get(endpoint, { bypassCache });
    if (res?.data) {
      SALON_MEMORY_CACHE.set(salonId, res);
    }
    return res;
  },

  getCachedSalonById: (salonId) => {
    return SALON_MEMORY_CACHE.get(salonId) || null;
  },

  getBranches: async (params = {}) => {
    const queryParams = resolveCityParam(params);
    const query = new URLSearchParams(queryParams).toString();
    const endpoint = `/browse/branches${query ? `?${query}` : ""}`;
    return await apiClient.get(endpoint);
  },

  getBranchById: async (branchId) => {
    return await apiClient.get(`/browse/branches/${safePathId(branchId, "branchId")}`);
  },

  getBranchServices: async (branchId) => {
    const res = await apiClient.get(`/browse/branches/${safePathId(branchId, "branchId")}/services`);
    if (res?.data) {
      SERVICES_MEMORY_CACHE.set(branchId, res);
    }
    return res;
  },

  getCachedBranchServices: (branchId) => {
    return SERVICES_MEMORY_CACHE.get(branchId) || null;
  },

  getBranchSlots: async (branchId, date, staffId, serviceId) => {
    const params = new URLSearchParams();
    if (date) params.append("date", date);
    if (staffId) params.append("staffId", staffId);
    if (serviceId) params.append("serviceId", serviceId);
    const query = params.toString();
    return await apiClient.get(`/browse/branches/${safePathId(branchId, "branchId")}/slots${query ? `?${query}` : ""}`);
  },

  getBranchStaff: async (branchId) => {
    return await apiClient.get(`/browse/branches/${safePathId(branchId, "branchId")}/staff`);
  },

  getBranchReviews: async (branchId) => {
    return await apiClient.get(`/browse/branches/${safePathId(branchId, "branchId")}/reviews`);
  },

  getSalonReviews: async (salonId) => {
    return await apiClient.get(`/browse/salons/${safePathId(salonId, "salonId")}/reviews`);
  },
};
