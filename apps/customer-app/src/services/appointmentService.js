// src/services/appointmentService.js
import { apiClient } from "./apiClient";

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function generateUuidV4() {
  if (typeof globalThis !== "undefined" && typeof globalThis.crypto?.randomUUID === "function") {
    const id = globalThis.crypto.randomUUID();
    if (UUID_V4_REGEX.test(id)) return id;
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const appointmentService = {
  bookAppointment: async ({ slotId, serviceId, serviceIds, customerNotes, guests, promoCode, offerId, idempotencyKey }) => {
    const key = idempotencyKey && UUID_V4_REGEX.test(idempotencyKey) ? idempotencyKey : generateUuidV4();
    return await apiClient.post(
      "/appointments",
      {
        slotId,
        serviceId,
        serviceIds,
        customerNotes,
        guests,
        ...(promoCode ? { promoCode } : {}),
        ...(offerId ? { offerId } : {}),
      },
      {
        headers: {
          "Idempotency-Key": key,
        },
      }
    );
  },

  // Remember the slot/service the customer selected so the backend can send a
  // reminder if they leave without completing the booking.
  saveBookingIntent: async ({ slotId, serviceIds }) => {
    return await apiClient.post("/appointments/intent", {
      slotId,
      serviceIds,
    });
  },

  getBookingIntent: async () => {
    return await apiClient.get("/appointments/intent", { bypassCache: true });
  },

  clearBookingIntent: async () => {
    return await apiClient.delete("/appointments/intent");
  },

  getAppointments: async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/appointments${query ? `?${query}` : ""}`;
    return await apiClient.get(endpoint);
  },

  getAppointmentById: async (id) => {
    return await apiClient.get(`/appointments/${id}`);
  },

  cancelAppointment: async (id, reason) => {
    return await apiClient.patch(`/appointments/${id}/status`, {
      status: "CANCELLED",
      note: reason,
    });
  },

  rescheduleAppointment: async (id, newSlotId) => {
    return await apiClient.patch(`/appointments/${id}/reschedule`, {
      newSlotId,
      slotId: newSlotId,
    });
  },

  rateAppointment: async (id, score, review) => {
    return await apiClient.post(`/appointments/${id}/review`, {
      score,
      review,
    });
  },

  submitReview: async (id, score, review) => {
    return await apiClient.post(`/appointments/${id}/review`, {
      score,
      review,
    });
  },
};
