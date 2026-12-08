// Builds BookingScreen params from a booking.reminder notification payload.
// The reminder is sent while the app is closed, so it carries everything the
// booking screen needs to reopen on the held slot without an extra fetch.
export const buildBookingParamsFromNotificationData = (data) => {
  if (!data || !data.slotId) return null;

  const services =
    Array.isArray(data.services) && data.services.length > 0
      ? data.services.map((service) => ({
          _id: service.id,
          name: service.name,
          price: service.price ?? 0,
          durationMinutes: service.durationMinutes ?? 30,
        }))
      : data.serviceId
        ? [
            {
              _id: data.serviceId,
              name: data.serviceName || "Service",
              price: data.servicePrice ?? 0,
              durationMinutes: data.serviceDuration ?? 30,
            },
          ]
        : [];

  const initialStaff =
    data.staffId && data.staffId !== "null"
      ? { _id: data.staffId, name: data.staffName || "Any Available" }
      : null;

  return {
    salon: {
      _id: data.salonId,
      name: data.salonName || "Salon",
    },
    branch: {
      _id: data.branchId,
      name: data.branchName || "",
    },
    service: services[0] || undefined,
    selectedServices: services,
    initialSlot: {
      _id: data.slotId,
      startTime: data.startTime,
      endTime: data.endTime,
      staffName: data.staffName,
      status: "AVAILABLE",
    },
    initialDate: data.date,
    initialStaff,
    trackIntentOnMount: false,
  };
};

export const isBookingReminder = (data) =>
  data?.type === "booking.reminder" && Boolean(data?.slotId);
