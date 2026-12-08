// src/services/browseService.js
import { apiClient } from "./apiClient";
import { useLocationStore } from "../store/useLocationStore";
import { cleanCityName } from "./locationService";

const SERVICES_MEMORY_CACHE = new Map();
const SALON_MEMORY_CACHE = new Map();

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
    return await apiClient.get(endpoint);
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
    return await apiClient.get(`/banners/salon/${salonId}`, { bypassCache: true });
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
    return await apiClient.get(endpoint, { bypassCache });
  },

  getSalonById: async (salonId, { bypassCache = false } = {}) => {
    const endpoint = `/browse/salons/${salonId}${bypassCache ? "?fresh=1" : ""}`;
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
    return await apiClient.get(`/browse/branches/${branchId}`);
  },

  getBranchServices: async (branchId) => {
    const res = await apiClient.get(`/browse/branches/${branchId}/services`);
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
    return await apiClient.get(`/browse/branches/${branchId}/slots${query ? `?${query}` : ""}`);
  },

  getBranchStaff: async (branchId) => {
    return await apiClient.get(`/browse/branches/${branchId}/staff`);
  },

  getBranchReviews: async (branchId) => {
    return await apiClient.get(`/browse/branches/${branchId}/reviews`);
  },

  getSalonReviews: async (salonId) => {
    return await apiClient.get(`/browse/salons/${salonId}/reviews`);
  },

  addBranchReview: async (branchId, rating, comment, serviceName) => {
    return await apiClient.post(`/browse/branches/${branchId}/reviews`, {
      rating,
      comment,
      serviceName,
    });
  },
};
