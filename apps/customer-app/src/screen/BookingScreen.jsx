import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Platform, StatusBar, TextInput, Share, Clipboard } from 'react-native';
import { Image } from 'expo-image';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FF } from '../theme';
import { triggerHaptic } from '../theme/appleMotion';
import SuccessAnimation from '../components/SuccessAnimation';
import SlotPicker from '../components/SlotPicker';
import ErrorCardModal from '../components/ErrorCardModal';
import ConflictModal from '../components/ConflictModal';
import { browseService } from '../services/browseService';
import { appointmentService } from '../services/appointmentService';
import { paiseToINR, toLocalDateStr } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import VerifyEmailModal from '../components/VerifyEmailModal';
import DistrictAmbientAura from '../components/DistrictAmbientAura';
import MustacheLoader from '../components/MustacheLoader';

export default function BookingScreen({
  salon,
  branch,
  service,
  selectedServices,
  initialSlot,
  initialDate,
  initialStaff,
  trackIntentOnMount = false,
  goBack,
  navigate,
}) {
  const { isAuthenticated, user } = useAuth();
  const { theme, isDark } = useTheme();
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme?.gold || "#F5C451";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const mutedColor = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === 'android';
  const topInset = Math.max(insets.top, isAndroid ? (StatusBar.currentHeight || 24) : 12) + 8;
  const bottomInset = isAndroid ? Math.max(insets.bottom, 36) + 12 : Math.max(insets.bottom, 16) + 8;
  const todayObj = new Date();
  const todayStr = toLocalDateStr(todayObj);

  const allServices = selectedServices && selectedServices.length > 0 ? selectedServices : (service ? [service] : []);
  const rawTotalPrice = allServices.reduce((sum, s) => sum + (s.price || 0), 0);
  const totalDurationMinutes = allServices.reduce((sum, s) => sum + (s.durationMinutes || s.duration || 30), 0);

  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState(initialDate || todayStr);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(initialSlot || null);
  const initialSlotRef = useRef(initialSlot || null);
  const initialDateRef = useRef(initialDate || null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [createdBookingId, setCreatedBookingId] = useState(null);
  const [copiedBookingId, setCopiedBookingId] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [conflictModalVisible, setConflictModalVisible] = useState(false);
  const [conflictData, setConflictData] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(null);
  const [availableOffers, setAvailableOffers] = useState([]);
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(initialStaff || null);

  const discountAmount = promoApplied ? promoApplied.discount : 0;
  const finalTotal = Math.max(0, rawTotalPrice - discountAmount);

  // Auto-fetch & auto-apply the salon's best active offer at checkout
  useEffect(() => {
    const salonId = salon?._id || salon?.id;
    if (!salonId || rawTotalPrice <= 0) return;
    let cancelled = false;
    browseService
      .getSalonOffers(salonId)
      .then((res) => {
        if (cancelled) return;
        const offers = Array.isArray(res?.data) ? res.data : [];
        const serviceIds = allServices.map((s) => String(s._id || s.id)).filter(Boolean);
        const computeOfferDisc = (o) => {
          const applicableIds = Array.isArray(o.applicableServiceIds)
            ? o.applicableServiceIds.map((id) => String(id))
            : [];
          if (applicableIds.length > 0 && serviceIds.length > 0) {
            if (!serviceIds.some((id) => applicableIds.includes(id))) return 0;
          }
          const minBillInr = Number(o.minBill) || 0;
          if (minBillInr > 0 && rawTotalPrice < Math.round(minBillInr * 100)) return 0;
          const type = o.offerType === 'fixed' ? 'fixed' : 'percentage';
          const val = o.discountValue !== undefined && o.discountValue !== null ? Number(o.discountValue) : Number(o.discountPercentage) || 0;
          if (val <= 0) return 0;
          if (type === 'fixed') return Math.min(rawTotalPrice, Math.round(val * 100));
          let d = Math.round((rawTotalPrice * Math.min(100, val)) / 100);
          const maxInr = Number(o.maxDiscount);
          if (Number.isFinite(maxInr) && maxInr > 0) d = Math.min(d, Math.round(maxInr * 100));
          return Math.min(rawTotalPrice, d);
        };
        const eligible = offers
          .filter((o) => Number(o.discountValue || o.discountPercentage) > 0)
          .sort((a, b) => computeOfferDisc(b) - computeOfferDisc(a));
        setAvailableOffers(eligible);
        const salonSpecific = eligible.filter((o) => Boolean(o.salonId) && computeOfferDisc(o) > 0);
        if (salonSpecific.length > 0) {
          const best = salonSpecific[0];
          const disc = computeOfferDisc(best);
          const type = best.offerType === 'fixed' ? 'fixed' : 'percentage';
          const val = best.discountValue !== undefined && best.discountValue !== null ? Number(best.discountValue) : Number(best.discountPercentage) || 0;
          setPromoApplied((prev) =>
            prev || {
              code: best.promoCode || 'SALON OFFER',
              discount: disc,
              label: type === 'fixed' ? `₹${val} off (${best.title})` : `${val}% off (${best.title})`,
              details: best.details || '',
              bannerId: best._id,
              isAuto: !best.promoCode,
            }
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [salon?._id, salon?.id, rawTotalPrice]);

  // A guest who picked a slot is sent through login and comes back with the
  // slot in route params. Only then do we start tracking the abandoned booking.
  useEffect(() => {
    if (!trackIntentOnMount || !isAuthenticated) return;
    const slotId = initialSlot?._id || initialSlot?.id;
    const serviceIds = allServices.map((s) => s._id || s.id).filter(Boolean);
    if (!slotId || serviceIds.length === 0) return;
    appointmentService
      .saveBookingIntent({ slotId, serviceIds })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackIntentOnMount, isAuthenticated]);

  // Tapping a reminder while the Booking screen is already open updates the
  // route params without remounting, so sync the restored slot explicitly.
  useEffect(() => {
    if (!initialSlot) return;
    initialSlotRef.current = initialSlot;
    initialDateRef.current = initialDate || todayStr;
    setSelectedDate(initialDate || todayStr);
    setSelectedStaff(initialStaff || null);
    setSelectedSlot(initialSlot);
    setSlots((prev) => {
      const id = initialSlot._id || initialSlot.id;
      const exists = prev.some(
        (slot) =>
          (slot._id || slot.id) === id ||
          (initialSlot.startTime && slot.startTime === initialSlot.startTime)
      );
      if (exists) return prev;
      return [
        ...prev,
        { ...initialSlot, status: initialSlot.status || 'AVAILABLE' },
      ].sort((a, b) =>
        String(a.startTime || '').localeCompare(String(b.startTime || ''))
      );
    });
    setStep(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSlot, initialDate, initialStaff]);

  const handleApplyPromo = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return;
    setPromoError('');
    setPromoLoading(true);
    try {
      const salonId = salon?._id || salon?.id || null;
      const serviceIds = allServices.map((s) => String(s._id || s.id)).filter(Boolean);
      const res = await browseService.validateOffer({
        promoCode: code,
        salonId,
        totalAmount: rawTotalPrice,
        serviceIds,
      });
      const data = res?.data;
      if (data && data.discountAmount > 0) {
        const discountLabel =
          data.offerType === 'fixed'
            ? `₹${data.discountValue} off (${data.title})`
            : `${data.discountPercentage}% off (${data.title})`;
        setPromoApplied({
          code: data.promoCode || code,
          discount: data.discountAmount,
          label: discountLabel,
          details: data.details || '',
          bannerId: data.bannerId,
        });
        setPromoError('');
      } else {
        setPromoApplied(null);
        setPromoError('Invalid or expired promo code');
      }
    } catch (err) {
      setPromoApplied(null);
      setPromoError(err?.message || 'Invalid or expired promo code');
    } finally {
      setPromoLoading(false);
    }
  };

  const handleRemovePromo = () => {
    setPromoApplied(null);
    setPromoCode('');
    setPromoError('');
  };

  const handleSelectOffer = (offer) => {
    const serviceIds = allServices.map((s) => String(s._id || s.id)).filter(Boolean);
    const applicableIds = Array.isArray(offer.applicableServiceIds)
      ? offer.applicableServiceIds.map((id) => String(id))
      : [];
    if (applicableIds.length > 0 && serviceIds.length > 0) {
      const matches = serviceIds.some((id) => applicableIds.includes(id));
      if (!matches) {
        setPromoError('This offer is not applicable to your selected services');
        return;
      }
    }

    const minBillInr = Number(offer.minBill) || 0;
    if (minBillInr > 0 && rawTotalPrice < Math.round(minBillInr * 100)) {
      setPromoError(`Minimum bill of ₹${minBillInr} is required for this offer`);
      return;
    }

    const offerType = offer.offerType === 'fixed' ? 'fixed' : 'percentage';
    const rawVal =
      offer.discountValue !== undefined && offer.discountValue !== null
        ? Number(offer.discountValue)
        : Number(offer.discountPercentage) || 0;

    let disc = 0;
    if (offerType === 'fixed') {
      disc = Math.min(rawTotalPrice, Math.round(rawVal * 100));
    } else {
      const pct = Math.max(0, Math.min(100, rawVal));
      disc = Math.round((rawTotalPrice * pct) / 100);
      const maxDiscInr = Number(offer.maxDiscount);
      if (Number.isFinite(maxDiscInr) && maxDiscInr > 0) {
        disc = Math.min(disc, Math.round(maxDiscInr * 100));
      }
      disc = Math.min(rawTotalPrice, disc);
    }
    if (disc <= 0) return;

    const label =
      offerType === 'fixed'
        ? `₹${rawVal} off (${offer.title})`
        : `${rawVal}% off (${offer.title})`;

    setPromoApplied({
      code: offer.promoCode || 'SALON OFFER',
      discount: disc,
      label,
      details: offer.details || '',
      bannerId: offer._id,
      isAuto: !offer.promoCode,
    });
    setPromoCode(offer.promoCode || '');
    setPromoError('');
  };

  useEffect(() => {
    if (!branch) return;
    const branchId = branch._id || branch.id || branch;
    browseService.getBranchStaff(branchId).then((res) => {
      const staff = res?.data?.data?.staff || res?.data?.staff || [];
      setStaffList(staff);
    }).catch(() => {});
  }, [branch]);

  useEffect(() => {
    if (!branch) return;
    let cancelled = false;
    const fetchSlots = async () => {
      setLoadingSlots(true);
      const restoringInitialSlot =
        Boolean(initialSlotRef.current) &&
        selectedDate === (initialDateRef.current || selectedDate);
      if (!restoringInitialSlot) setSelectedSlot(null);
      setErrorMessage(null);
      try {
        const branchId = branch._id || branch.id || branch;
        const sId = service ? (service._id || service.id) : undefined;
        const staffId = selectedStaff ? (selectedStaff._id || selectedStaff.id) : undefined;
        const res = await browseService.getBranchSlots(branchId, selectedDate, staffId, sId);
        if (cancelled) return;
        const raw = res.data?.availability || res.data?.slots || (Array.isArray(res.data) ? res.data : []);
        const slotMap = new Map();
        if (Array.isArray(raw)) {
          raw.forEach((item) => {
            if (item.slots && Array.isArray(item.slots)) {
              item.slots.forEach((s) => {
                const timeKey = s.startTime;
                if (!timeKey) return;
                const newSlot = { _id: s.slotId, startTime: s.startTime, endTime: s.endTime, staffName: item.staffName, status: s.status || 'AVAILABLE' };
                if (!slotMap.has(timeKey)) { slotMap.set(timeKey, newSlot); } else {
                  const existing = slotMap.get(timeKey);
                  const existingAvailable = (existing.status || '').toUpperCase() === 'AVAILABLE';
                  const newAvailable = (newSlot.status || '').toUpperCase() === 'AVAILABLE';
                  if (!existingAvailable && newAvailable) { slotMap.set(timeKey, newSlot); }
                }
              });
            } else {
              const timeKey = item.startTime || item.time;
              if (timeKey && !slotMap.has(timeKey)) { slotMap.set(timeKey, item); }
            }
          });
        }
        const now = new Date();
        const todayStr = toLocalDateStr(now);
        const isToday = selectedDate === todayStr;
        const currentMinutes = now.getHours() * 60 + now.getMinutes();

        const filteredSlots = Array.from(slotMap.values()).filter((slot) => {
          if (!isToday) return true;
          const [h, m] = (slot.startTime || '').split(':').map(Number);
          if (isNaN(h)) return true;
          return (h * 60 + (m || 0)) > currentMinutes;
        });

        // The availability endpoint hides slots held by this customer, so put
        // the reminder slot back into the list and keep it selected.
        let nextSlots = filteredSlots;
        const pendingInitial = initialSlotRef.current;
        if (
          pendingInitial &&
          selectedDate === (initialDateRef.current || selectedDate)
        ) {
          const pendingId = pendingInitial._id || pendingInitial.id;
          const alreadyPresent = nextSlots.some(
            (slot) =>
              (slot._id || slot.id) === pendingId ||
              (pendingInitial.startTime &&
                slot.startTime === pendingInitial.startTime)
          );
          if (!alreadyPresent) {
            nextSlots = [
              ...nextSlots,
              { ...pendingInitial, status: pendingInitial.status || 'AVAILABLE' },
            ];
          }
          nextSlots = [...nextSlots].sort((a, b) =>
            String(a.startTime || '').localeCompare(String(b.startTime || ''))
          );
          setSelectedSlot(pendingInitial);
          initialSlotRef.current = null;
        }

        setSlots(nextSlots);
      } catch (err) {
        if (!cancelled) setSlots([]);
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    };
    fetchSlots();
    return () => { cancelled = true; };
  }, [branch, selectedDate, selectedStaff]);

  const handleSelectSlot = (slot) => {
    setSelectedSlot(slot);
    if (!isAuthenticated || !slot) return;
    const slotId = slot._id || slot.id;
    const serviceIds = allServices.map((s) => s._id || s.id).filter(Boolean);
    if (!slotId || serviceIds.length === 0) return;
    appointmentService
      .saveBookingIntent({ slotId, serviceIds })
      .catch(() => {});
  };

  const handleSelectDate = (date) => {
    if (!date || date === selectedDate) return;
    setSelectedDate(date);
    if (isAuthenticated) {
      appointmentService.clearBookingIntent().catch(() => {});
    }
  };

  const handleConfirmBooking = async () => {
    setErrorMessage(null);
    if (!isAuthenticated) {
      if (navigate) {
        navigate('Login', {
          redirectTo: 'Booking',
          redirectData: {
            salon,
            branch,
            service,
            selectedServices: allServices,
            initialSlot: selectedSlot,
            initialDate: selectedDate,
            initialStaff: selectedStaff,
            trackIntentOnMount: true,
          },
        });
      }
      return;
    }
    if (!selectedSlot) {
      setErrorMessage('Please select a time slot');
      return;
    }
    const isVerified = Boolean(user?.isEmailVerified || user?.email_verified);
    if (user && !isVerified) {
      setShowVerifyModal(true);
      return;
    }
    setSubmitting(true);
    try {
      const slotId = selectedSlot._id || selectedSlot.id;
      const serviceId = service ? (service._id || service.id) : (allServices[0]?._id || allServices[0]?.id);
      const serviceIds = allServices.map((s) => s._id || s.id).filter(Boolean);

      const res = await appointmentService.bookAppointment({
        slotId,
        serviceId,
        serviceIds,
        customerNotes: '',
        guests: 1,
        ...(promoApplied?.bannerId ? { offerId: promoApplied.bannerId } : {}),
        ...(promoApplied?.code && !promoApplied?.isAuto ? { promoCode: promoApplied.code } : {}),
      });
      const bookedAppt = res?.data?.appointment || res?.data || res?.appointment || {};
      const realId = bookedAppt.publicId || bookedAppt._id || bookedAppt.id || null;
      setCreatedBookingId(realId ? String(realId) : null);
      setBookingSuccess(true);
      triggerHaptic("success");
    } catch (err) {
      if (err.conflictAppointment || (err.message && err.message.toLowerCase().includes('already have an appointment'))) {
        setConflictData(err.conflictAppointment || { salonName: salon?.name, serviceName: service?.name, date: selectedDate, startTime: selectedSlot?.startTime });
        setConflictModalVisible(true);
      } else {
        setErrorMessage(err.message || err.toString() || 'Failed to book appointment');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);



  const primarySvc = allServices[0] || {};
  const branchName = salon?.name || branch?.name || "Salon";
  const branchAddress =
    (branch?.name && salon?.name && branch.name !== salon.name
      ? `${branch.name}${branch?.address?.city ? `, ${branch.address.city}` : ""}`
      : null) ||
    branch?.address?.city ||
    branch?.address?.street ||
    "";
  const rawRating =
    typeof salon?.rating === "number" || typeof salon?.rating === "string"
      ? salon.rating
      : salon?.rating?.avgScore ||
        salon?.avgRating ||
        salon?.ratingAverage ||
        salon?.reviewAvg ||
        branch?.rating ||
        branch?.avgRating ||
        5.0;

  const numericRating =
    typeof rawRating === "number"
      ? rawRating
      : parseFloat(rawRating) || 5.0;

  const ratingStr = numericRating.toFixed(1);

  const reviewCount =
    typeof salon?.reviewCount === "number" && salon.reviewCount > 0
      ? salon.reviewCount
      : typeof salon?.totalReviews === "number" && salon.totalReviews > 0
      ? salon.totalReviews
      : typeof salon?.reviewsCount === "number" && salon.reviewsCount > 0
      ? salon.reviewsCount
      : typeof salon?.rating?.totalReviews === "number" && salon.rating.totalReviews > 0
      ? salon.rating.totalReviews
      : Array.isArray(salon?.reviews) && salon.reviews.length > 0
      ? salon.reviews.length
      : typeof branch?.reviewCount === "number" && branch.reviewCount > 0
      ? branch.reviewCount
      : 0;

  const formattedReviews =
    reviewCount >= 1000
      ? (reviewCount / 1000).toFixed(1).replace(/\.0$/, "") + "k"
      : reviewCount;

  const rating = reviewCount === 0 ? "New" : ratingStr;
  const distance = branch?.distance ? ` • ${branch.distance} km` : salon?.distance ? ` • ${salon.distance} km` : "";

  const formattedDate = new Date(selectedDate).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  const escapeHtml = (val) =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const handleShareBooking = async () => {
    try {
      const htmlContent = `
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no" />
            <style>
              body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #111827; }
              .header { text-align: center; margin-bottom: 30px; }
              .header h1 { color: #6F2A3B; margin: 0; font-size: 28px; }
              .header p { color: #6B7280; font-size: 16px; margin-top: 8px; }
              .card { border: 1px solid #E5E7EB; border-radius: 12px; padding: 24px; background: #F9FAFB; }
              .row { display: flex; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid #E5E7EB; }
              .row:last-child { border-bottom: none; }
              .label { color: #6B7280; font-weight: 600; font-size: 14px; }
              .value { font-weight: 700; font-size: 14px; text-align: right; }
              .value-sub { color: #6B7280; font-size: 12px; font-weight: normal; margin-top: 4px; }
              .footer { text-align: center; margin-top: 40px; color: #6B7280; font-size: 14px; font-style: italic; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>Booking Confirmed!</h1>
              <p>Your appointment is secured.</p>
            </div>
            <div class="card">
              <div class="row">
                <div class="label">Service</div>
                <div class="value">
                  ${escapeHtml(primarySvc.name || "Haircut & Styling")}
                  <div class="value-sub">${escapeHtml(totalDurationMinutes)} mins • ${escapeHtml(paiseToINR(finalTotal))}</div>
                </div>
              </div>
              <div class="row">
                <div class="label">Date & Time</div>
                <div class="value">${escapeHtml(formattedDate)} • ${escapeHtml(selectedSlot?.startTime || "10:30 AM")}</div>
              </div>
              <div class="row">
                <div class="label">Location</div>
                <div class="value">
                  ${escapeHtml(branchName)}
                  <div class="value-sub">${escapeHtml(branchAddress)}</div>
                </div>
              </div>
              <div class="row">
                <div class="label">Stylist</div>
                <div class="value">${escapeHtml(selectedStaff?.name || "Any Available")}</div>
              </div>
            </div>
            <div class="footer">
              Thank you for choosing us! Self care is a step towards a happier you.
            </div>
          </body>
        </html>
      `;

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        const { uri } = await Print.printToFileAsync({ html: htmlContent });
        await Sharing.shareAsync(uri, { UTI: 'com.adobe.pdf', mimeType: 'application/pdf', dialogTitle: 'Share Booking Receipt' });
        return;
      }
      await Share.share({
        title: 'Booking Confirmed!',
        message: `Booking Confirmed at ${branchName}\nService: ${primarySvc.name || 'Haircut & Styling'} (${totalDurationMinutes} mins • ${paiseToINR(finalTotal)})\nDate & Time: ${formattedDate} • ${selectedSlot?.startTime || '10:30 AM'}\nLocation: ${branchAddress}`,
      });
    } catch (error) {
      if (error?.name === 'AbortError' || error?.message === 'User did not share') return;
      try {
        await Share.share({
          title: 'Booking Confirmed!',
          message: `Booking Confirmed at ${branchName}\nService: ${primarySvc.name || 'Haircut & Styling'} (${paiseToINR(finalTotal)})\nDate & Time: ${formattedDate} • ${selectedSlot?.startTime || '10:30 AM'}`,
        });
      } catch (fallbackErr) {
        console.error("Share error:", fallbackErr || error);
        setErrorMessage(error?.message || "Could not share booking receipt");
      }
    }
  };

  if (bookingSuccess) {
    return (
      <ScrollView contentContainerStyle={[styles.successScreenWrapper, { paddingTop: topInset + 40 }]} showsVerticalScrollIndicator={false}>
        <ErrorCardModal visible={!!errorMessage} title="Booking Notice" message={errorMessage} onClose={() => setErrorMessage(null)} />
        <View style={styles.successHeader}>
          <SuccessAnimation size={80} color={C.main} bgColor={C.crimsonTint} delay={200} />
          <Text style={styles.successTitle}>Booking Successful!</Text>
          <Text style={styles.successSub}>
            Your appointment has been confirmed.{"\n"}We look forward to seeing you!
          </Text>
        </View>

        <View style={styles.successDetailsCard}>
          <View style={styles.successServiceRow}>
            <Image source={primarySvc.image || salon?.coverImage || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=500'} style={styles.successServiceImg} contentFit="cover" placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }} transition={300} />
            <View style={styles.successServiceInfo}>
              <Text style={styles.successServiceName}>{primarySvc.name || "Haircut & Styling"}</Text>
              <Text style={styles.successServiceDesc}>Professional haircut with styling</Text>
              <View style={styles.successServiceMeta}>
                <Ionicons name="time-outline" size={14} color={C.muted} />
                <Text style={styles.successServiceMetaText}>{totalDurationMinutes} mins</Text>
                <Ionicons name="pricetag-outline" size={14} color={C.muted} style={{ marginLeft: 12 }} />
                <Text style={styles.successServiceMetaText}>{paiseToINR(rawTotalPrice)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.successDivider} />

          <View style={styles.successDetailRow}>
            <View style={[styles.successIconBox, { backgroundColor: C.lifted }]}>
              <Ionicons name="person-outline" size={18} color={C.main} />
            </View>
            <View style={styles.successDetailTextWrap}>
              <Text style={styles.successDetailLabel}>Stylist</Text>
              <Text style={styles.successDetailValue}>{selectedStaff?.name || "Any Available"}</Text>
            </View>
          </View>

          <View style={styles.successDivider} />

          <View style={styles.successDetailRow}>
            <View style={[styles.successIconBox, { backgroundColor: C.lifted }]}>
              <Ionicons name="calendar-outline" size={18} color={C.main} />
            </View>
            <View style={styles.successDetailTextWrap}>
              <Text style={styles.successDetailLabel}>Date & Time</Text>
              <Text style={styles.successDetailValue}>{formattedDate} • {selectedSlot?.startTime || '10:30 AM'}</Text>
            </View>
          </View>

          <View style={styles.successDivider} />

          <View style={styles.successDetailRow}>
            <View style={[styles.successIconBox, { backgroundColor: C.lifted }]}>
              <Ionicons name="location-outline" size={18} color={C.main} />
            </View>
            <View style={styles.successDetailTextWrap}>
              <Text style={styles.successDetailLabel}>Location</Text>
              <Text style={styles.successDetailValue}>{branchName}</Text>
              <Text style={styles.successDetailSubValue}>{branchAddress}</Text>
            </View>
          </View>

          <View style={styles.successDivider} />

          <View style={styles.successDetailRow}>
            <View style={[styles.successIconBox, { backgroundColor: C.lifted }]}>
              <Ionicons name="document-text-outline" size={18} color={C.main} />
            </View>
            <View style={styles.successDetailTextWrap}>
              <Text style={styles.successDetailLabel}>Booking ID</Text>
              <Text style={styles.successDetailValue}>{createdBookingId || "Confirmed"}</Text>
            </View>
            {createdBookingId ? (
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={() => {
                  triggerHaptic("selection");
                  Clipboard.setString(createdBookingId);
                  setCopiedBookingId(true);
                  setTimeout(() => setCopiedBookingId(false), 2000);
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.copyBtnText}>{copiedBookingId ? "Copied" : "Copy"}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <TouchableOpacity style={styles.viewBookingsBtn} onPress={() => navigate && navigate('Bookings')} activeOpacity={0.88}>
          <Text style={styles.viewBookingsText}>View My Bookings</Text>
          <Ionicons name="arrow-forward" size={18} color={C.textLight} style={{ marginLeft: 8 }} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.shareBtn} onPress={handleShareBooking} activeOpacity={0.75}>
          <Ionicons name="share-outline" size={18} color={C.main} style={{ marginRight: 8 }} />
          <Text style={styles.shareBtnText}>Share Booking</Text>
        </TouchableOpacity>

        <View style={styles.successFooter}>
          <View style={styles.leafCircle}>
            <Ionicons name="leaf" size={16} color={C.main} />
          </View>
          <Text style={styles.footerQuote}>Self care is a step{"\n"}towards a happier you!</Text>
          <View style={styles.heartRow}>
            <View style={styles.heartLine} />
            <Ionicons name="heart-outline" size={16} color={C.main} style={{ marginHorizontal: 8 }} />
            <View style={styles.heartLine} />
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <DistrictAmbientAura isDark={isDark} height={420} variant="booking" />
      <ErrorCardModal visible={!!errorMessage} title="Booking Notice" message={errorMessage} onClose={() => setErrorMessage(null)} />
      <ConflictModal visible={conflictModalVisible} conflictData={conflictData} onClose={() => setConflictModalVisible(false)} onViewAppointments={() => { setConflictModalVisible(false); if (navigate) navigate('Bookings'); }} />
      <VerifyEmailModal visible={showVerifyModal} email={user?.email} onClose={() => setShowVerifyModal(false)} onVerified={() => setShowVerifyModal(false)} />

      <View style={[styles.header, { paddingTop: topInset }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => step === 2 ? setStep(1) : goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={20} color={inkColor} />
        </TouchableOpacity>
        <View style={styles.stepPill}>
          <View style={[styles.stepDot, { backgroundColor: gold }]} />
          <Text style={styles.stepPillText}>Step {step} of 2</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>{step === 1 ? "Select Date & Time" : "Booking Summary"}</Text>
        <Text style={styles.pageSubTitle}>
          {step === 1 ? "Pick your stylist, preferred date, and available time slot" : "Review your booking details before confirming"}
        </Text>

        {/* Unified Open Salon + Service Strip (Step 1 only; Step 2 embeds salon inside its unified pass) */}
        {step === 1 && (
          <View style={styles.contextStrip}>
            <View style={styles.contextSalonRow}>
              <Image
                source={salon?.coverImage || salon?.images?.[0] || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=500'}
                style={styles.salonImg}
                contentFit="cover"
                placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }}
                transition={300}
              />
              <View style={styles.salonInfo}>
                <Text style={styles.salonName} numberOfLines={1}>{branchName}</Text>
                <View style={styles.contextMetaRow}>
                  <Ionicons name="star" size={11} color={gold} />
                  <Text style={styles.ratingTxt}>{rating}</Text>
                  <Text style={styles.metaSep}>•</Text>
                  <Ionicons name="location-outline" size={11} color={mutedColor} />
                  <Text style={styles.locationTxt} numberOfLines={1}>{branchAddress}{distance}</Text>
                </View>
              </View>
            </View>

            <View style={styles.contextServiceRow}>
              <View style={styles.svcPillBadge}>
                <Ionicons name="cut-outline" size={13} color={primary} />
              </View>
              <View style={styles.svcInfo}>
                <Text style={styles.svcName} numberOfLines={1}>{primarySvc.name || "Haircut - Classic"}</Text>
                <Text style={styles.svcSub}>{totalDurationMinutes} mins · {selectedStaff?.name || "Any stylist"}</Text>
              </View>
              <Text style={styles.svcPrice}>{paiseToINR(rawTotalPrice)}</Text>
            </View>
          </View>
        )}

        {step === 1 ? (
          <>
            {/* Open Circular Stylist Picker (no rectangular boxes) */}
            {staffList.length > 0 && (
              <View style={styles.stylistSection}>
                <Text style={styles.sectionTitle}>Choose Stylist</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stylistScroll}>
                  <TouchableOpacity
                    style={styles.stylistItem}
                    onPress={() => { triggerHaptic("light"); setSelectedStaff(null); }}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.stylistRing, !selectedStaff && styles.stylistRingActive]}>
                      <View style={[styles.stylistAvatar, !selectedStaff && styles.stylistAvatarSelected]}>
                        <Ionicons name="people" size={20} color={!selectedStaff ? "#FFFFFF" : mutedColor} />
                      </View>
                    </View>
                    <Text style={[styles.stylistName, !selectedStaff && styles.stylistNameSelected]}>Any</Text>
                  </TouchableOpacity>

                  {staffList.map((staff) => {
                    const isSelected = selectedStaff?._id === staff._id;
                    const initial = (staff.name || "S").charAt(0).toUpperCase();
                    return (
                      <TouchableOpacity
                        key={staff._id}
                        style={styles.stylistItem}
                        onPress={() => { triggerHaptic("light"); setSelectedStaff(staff); }}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.stylistRing, isSelected && styles.stylistRingActive]}>
                          {staff.avatar || staff.photoUrl ? (
                            <Image source={staff.avatar || staff.photoUrl} style={styles.stylistAvatarImg} contentFit="cover" />
                          ) : (
                            <View style={[styles.stylistAvatar, isSelected && styles.stylistAvatarSelected]}>
                              <Text style={[styles.stylistInitial, isSelected && { color: "#FFFFFF" }]}>{initial}</Text>
                            </View>
                          )}
                          {isSelected && (
                            <View style={styles.stylistCheckDot}>
                              <Ionicons name="checkmark" size={9} color="#140F28" />
                            </View>
                          )}
                        </View>
                        <Text style={[styles.stylistName, isSelected && styles.stylistNameSelected]} numberOfLines={1}>{staff.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <SlotPicker slots={slots} selectedSlot={selectedSlot} serviceDurationMinutes={totalDurationMinutes} onSelectSlot={handleSelectSlot} selectedDate={selectedDate} onSelectDate={handleSelectDate} workingHours={branch?.workingHours} />
          </>
        ) : (
          <>
            {/* Clean Unified Appointment Summary Card */}
            <View style={styles.summarySection}>
              <View style={styles.summaryCard}>
                {/* Salon header + Edit pill */}
                <View style={styles.passSalonRow}>
                  <Image
                    source={salon?.coverImage || salon?.images?.[0] || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=500'}
                    style={styles.passSalonImg}
                    contentFit="cover"
                    placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }}
                    transition={300}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.salonName} numberOfLines={1}>{branchName}</Text>
                    <Text style={styles.locationTxt} numberOfLines={1}>{branchAddress}</Text>
                  </View>
                  <TouchableOpacity style={styles.editPillBtn} onPress={() => setStep(1)} activeOpacity={0.75}>
                    <Text style={[styles.editLink, { color: primary }]}>Edit</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.passHairline} />

                {/* Clean Open Date & Time 2-column typography */}
                <View style={styles.passDateTimeRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.passKicker}>DATE</Text>
                    <Text style={styles.passBigVal} numberOfLines={1}>{formattedDate}</Text>
                  </View>
                  <View style={styles.passDividerV} />
                  <View style={{ flex: 1, paddingLeft: 6 }}>
                    <Text style={styles.passKicker}>TIME</Text>
                    <Text style={styles.passBigVal} numberOfLines={1}>
                      {selectedSlot?.startTime || '10:00 AM'}
                    </Text>
                  </View>
                </View>

                <View style={styles.passHairline} />

                {/* Services list */}
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    {allServices.length > 1 ? `Services (${allServices.length})` : "Service"}
                  </Text>
                  <View style={styles.summaryValWrap}>
                    {allServices.length > 1 ? (
                      allServices.map((svcItem, sIdx) => (
                        <Text key={svcItem._id || svcItem.id || sIdx} style={[styles.summaryVal, sIdx > 0 && { marginTop: 3 }]}>
                          {svcItem.name}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.summaryVal}>{primarySvc.name || "Haircut - Classic"}</Text>
                    )}
                    <Text style={styles.summaryValSub}>{totalDurationMinutes} mins</Text>
                  </View>
                </View>

                <View style={[styles.summaryRow, !promoApplied && { borderBottomWidth: 0, paddingBottom: 0 }]}>
                  <Text style={styles.summaryLabel}>Stylist</Text>
                  <Text style={styles.summaryVal}>{selectedStaff?.name || "Any Available"}</Text>
                </View>

                {promoApplied && (
                  <View style={[styles.summaryRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                    <Text style={styles.summaryLabel}>Offer Applied</Text>
                    <View style={styles.summaryValWrap}>
                      <Text style={[styles.summaryVal, { color: "#34D399" }]}>{promoApplied.code}</Text>
                      <Text style={styles.summaryValSub}>
                        {promoApplied.label} (−{paiseToINR(promoApplied.discount)})
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            </View>

            {/* Promo Code & Offers */}
            <View style={styles.summarySection}>
              <Text style={styles.sectionTitle}>Promo Code</Text>
              {promoApplied ? (
                <View>
                  <View style={styles.promoAppliedCard}>
                    <View style={styles.promoAppliedLeft}>
                      <View style={styles.promoSuccessBadge}>
                        <Ionicons name="pricetag" size={16} color="#34D399" />
                      </View>
                      <View style={styles.promoAppliedInfo}>
                        <Text style={styles.promoAppliedCode}>{promoApplied.code}</Text>
                        <Text style={styles.promoAppliedLabel}>
                          {promoApplied.label} — Save {paiseToINR(promoApplied.discount)}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={handleRemovePromo} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Ionicons name="close-circle" size={20} color={mutedColor} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.termsBox}>
                    <Text style={styles.termsTitle}>Terms &amp; Conditions</Text>
                    <Text style={styles.termsText}>
                      {promoApplied.details ||
                        'Valid on verified salon bookings via the HairX app. Cannot be combined with other offers.'}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.promoInputRow}>
                  <TextInput
                    style={styles.promoInput}
                    placeholder="Enter promo code"
                    placeholderTextColor={mutedColor}
                    value={promoCode}
                    onChangeText={(t) => { setPromoCode(t); setPromoError(''); }}
                    autoCapitalize="characters"
                    returnKeyType="done"
                    onSubmitEditing={handleApplyPromo}
                  />
                  <TouchableOpacity
                    style={[styles.promoApplyBtn, (!promoCode.trim() || promoLoading) && { opacity: 0.45 }]}
                    onPress={handleApplyPromo}
                    disabled={!promoCode.trim() || promoLoading}
                    activeOpacity={0.8}
                  >
                    {promoLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.promoApplyText}>Apply</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
              {promoError ? <Text style={styles.promoErrorText}>{promoError}</Text> : null}
              {availableOffers.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.offersHint}>Available offers for you</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10 }}
                  >
                    {availableOffers.map((offer) => {
                      const pct = Math.min(90, Number(offer.discountPercentage) || 0);
                      const savings = Math.round((rawTotalPrice * pct) / 100);
                      const isSelected = promoApplied?.bannerId === offer._id;
                      return (
                        <TouchableOpacity
                          key={offer._id}
                          onPress={() => { triggerHaptic("light"); handleSelectOffer(offer); }}
                          activeOpacity={0.85}
                          style={[styles.offerCard, isSelected && styles.offerCardSelected]}
                        >
                          <View style={styles.offerTopRow}>
                            <Text style={[styles.offerPctText, { color: isDark ? gold : primary }]}>
                              {pct}% OFF{offer.promoCode ? ` • ${offer.promoCode}` : ''}
                            </Text>
                            {isSelected && (
                              <Ionicons name="checkmark-circle" size={15} color={primary} />
                            )}
                          </View>
                          <Text style={styles.offerTitleText} numberOfLines={1}>
                            {offer.title}
                          </Text>
                          <Text style={styles.offerSaveText}>
                            Save {paiseToINR(savings)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* Open Receipt Breakdown (non-boxy) */}
            <View style={styles.receiptSection}>
              <Text style={styles.sectionTitle}>Price Details</Text>
              <View style={styles.receiptRow}>
                <Text style={styles.priceLabel}>Service Price</Text>
                <Text style={styles.priceVal}>{paiseToINR(rawTotalPrice)}</Text>
              </View>
              {discountAmount > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.priceLabel, { color: "#34D399" }]}>
                    Promo Discount ({promoApplied?.code || 'OFFER'})
                  </Text>
                  <Text style={[styles.priceVal, { color: "#34D399" }]}>−{paiseToINR(discountAmount)}</Text>
                </View>
              )}
              <View style={styles.receiptRow}>
                <Text style={styles.priceLabel}>
                  Platform Fee <Ionicons name="information-circle-outline" size={12} color={mutedColor} />
                </Text>
                <Text style={styles.priceVal}>₹0</Text>
              </View>
              <View style={styles.receiptTotalRow}>
                <Text style={styles.totalLabel}>Total Payable</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {discountAmount > 0 && (
                    <Text style={styles.strikeTotal}>{paiseToINR(rawTotalPrice)}</Text>
                  )}
                  <Text style={styles.totalVal}>{paiseToINR(finalTotal)}</Text>
                </View>
              </View>
              {discountAmount > 0 && (
                <View style={styles.savingsPill}>
                  <Ionicons name="sparkles" size={13} color="#34D399" />
                  <Text style={styles.savingsPillText}>
                    You save {paiseToINR(discountAmount)} with {promoApplied?.code || 'this offer'}
                  </Text>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: bottomInset }]}>
        {step === 1 ? (
          <TouchableOpacity 
            style={[styles.mainBtn, (!selectedSlot || loadingSlots) && styles.btnDisabled]} 
            disabled={!selectedSlot || loadingSlots} 
            onPress={() => setStep(2)}
          >
            <Text style={styles.mainBtnText}>Continue →</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.checkoutBarRow}>
            <View style={styles.checkoutTotalWrap}>
              <Text style={styles.checkoutTotalLabel}>Total · Pay at salon</Text>
              <Text style={styles.checkoutTotalVal}>{paiseToINR(finalTotal)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.checkoutBtn, submitting && styles.btnDisabled]}
              disabled={submitting}
              onPress={handleConfirmBooking}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.mainBtnText}>Confirm Booking →</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      <MustacheLoader
        visible={step === 1 && loadingSlots}
        label="Fetching available time slots…"
      />
    </View>
  );
}

function getStyles(theme = {}, isDark = false) {
  const bg = theme.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = isDark ? "#161424" : "#FFFFFF";
  const border = isDark ? "rgba(167, 139, 250, 0.20)" : "rgba(94, 53, 177, 0.11)";
  const ink = theme.ink || (isDark ? "#FFFFFF" : "#151226");
  const muted = theme.muted || (isDark ? "#9E98B8" : "#6D6782");
  const primary = theme.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme.gold || "#F5C451";
  const selectedBg = isDark ? "rgba(124, 92, 255, 0.22)" : "rgba(94, 53, 177, 0.10)";
  const iconTint = isDark ? "rgba(124, 92, 255, 0.16)" : "rgba(94, 53, 177, 0.09)";

  return StyleSheet.create({
    container: { flex: 1, backgroundColor: bg },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingBottom: 10, backgroundColor: "transparent" },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.90)",
      borderWidth: 1,
      borderColor: border,
    },
    stepPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.88)",
      borderWidth: 1,
      borderColor: border,
    },
    stepDot: { width: 6, height: 6, borderRadius: 3 },
    stepPillText: { fontSize: 11.5, fontFamily: "DMSans_600SemiBold", color: ink },
    contentContainer: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 140 },
    pageTitle: { fontFamily: "DMSans_700Bold", fontSize: 24, color: ink, letterSpacing: -0.4, marginBottom: 4 },
    pageSubTitle: { fontSize: 13, fontFamily: "DMSans_400Regular", color: muted, marginBottom: 18, lineHeight: 18 },
    contextStrip: {
      marginBottom: 24,
      paddingBottom: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: border,
    },
    contextSalonRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    salonImg: { width: 46, height: 46, borderRadius: 23, marginRight: 12 },
    salonInfo: { flex: 1, justifyContent: "center" },
    salonName: { fontSize: 16, fontFamily: "DMSans_700Bold", color: ink, marginBottom: 3, letterSpacing: -0.2 },
    contextMetaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
    ratingTxt: { fontSize: 12, color: ink, fontFamily: "DMSans_600SemiBold" },
    metaSep: { fontSize: 11, color: muted, marginHorizontal: 2 },
    locationTxt: { fontSize: 12, color: muted, fontFamily: "DMSans_400Regular", flexShrink: 1 },
    contextServiceRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: border,
    },
    svcPillBadge: { width: 32, height: 32, borderRadius: 16, backgroundColor: iconTint, alignItems: "center", justifyContent: "center", marginRight: 10 },
    svcInfo: { flex: 1, flexShrink: 1, paddingRight: 8 },
    svcName: { fontSize: 14.5, fontFamily: "DMSans_700Bold", color: ink, marginBottom: 1 },
    svcSub: { fontSize: 12, fontFamily: "DMSans_400Regular", color: muted },
    svcPrice: { fontSize: 16, fontFamily: "DMSans_700Bold", color: isDark ? gold : primary, flexShrink: 0 },
    stylistSection: { marginBottom: 24 },
    stylistScroll: { gap: 16, paddingVertical: 4 },
    stylistItem: { alignItems: "center", width: 66 },
    stylistRing: {
      width: 60,
      height: 60,
      borderRadius: 30,
      padding: 2.5,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 7,
      borderWidth: 1.5,
      borderColor: "transparent",
    },
    stylistRingActive: {
      borderColor: primary,
      shadowColor: primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.35 : 0.20,
      shadowRadius: 8,
    },
    stylistAvatar: { width: "100%", height: "100%", borderRadius: 28, backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(94, 53, 177, 0.08)", alignItems: "center", justifyContent: "center" },
    stylistAvatarImg: { width: "100%", height: "100%", borderRadius: 28 },
    stylistAvatarSelected: { backgroundColor: primary },
    stylistCheckDot: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: 17,
      height: 17,
      borderRadius: 8.5,
      backgroundColor: gold,
      borderWidth: 2,
      borderColor: bg,
      alignItems: "center",
      justifyContent: "center",
    },
    stylistInitial: { fontSize: 17, fontFamily: "DMSans_700Bold", color: muted },
    stylistName: { fontSize: 12, fontFamily: "DMSans_500Medium", color: muted, textAlign: "center", maxWidth: 66 },
    stylistNameSelected: { color: isDark ? "#FFFFFF" : primary, fontFamily: "DMSans_700Bold" },
    summarySection: { marginBottom: 22 },
    editLink: { fontSize: 12.5, fontFamily: "DMSans_600SemiBold" },
    sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 15.5, color: ink, letterSpacing: -0.2, marginBottom: 12 },
    summaryCard: { backgroundColor: surface, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: border },
    passSalonRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    passSalonImg: { width: 42, height: 42, borderRadius: 21 },
    editPillBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(124, 92, 255, 0.16)" : "rgba(94, 53, 177, 0.08)",
    },
    passHairline: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: border,
      marginVertical: 14,
    },
    passDateTimeRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    passKicker: { fontSize: 10.5, fontFamily: "DMSans_600SemiBold", color: muted, letterSpacing: 0.8, marginBottom: 3 },
    passBigVal: { fontSize: 15.5, fontFamily: "DMSans_700Bold", color: ink, letterSpacing: -0.2 },
    passDividerV: { width: StyleSheet.hairlineWidth, height: 30, backgroundColor: border, marginHorizontal: 12 },
    summaryRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border },
    summaryIcon: { width: 24, marginTop: 2 },
    summaryLabel: { flex: 1, fontSize: 13.5, fontFamily: "DMSans_400Regular", color: muted, marginTop: 1 },
    summaryValWrap: { flex: 2, alignItems: "flex-end" },
    summaryVal: { fontSize: 14, fontFamily: "DMSans_700Bold", color: ink, textAlign: "right" },
    summaryValSub: { fontSize: 12, fontFamily: "DMSans_400Regular", color: muted, marginTop: 2, textAlign: "right" },
    receiptSection: { marginBottom: 24, paddingTop: 4 },
    receiptRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },
    receiptTotalRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 8,
      paddingTop: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: border,
    },
    strikeTotal: { fontSize: 13, fontFamily: "DMSans_400Regular", color: muted, textDecorationLine: "line-through" },
    savingsPill: {
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(52, 211, 153, 0.14)" : "rgba(46, 125, 50, 0.08)",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      alignSelf: "flex-start",
    },
    savingsPillText: { fontSize: 12, fontFamily: "DMSans_600SemiBold", color: "#34D399" },
    priceLabel: { flex: 1, fontSize: 14, fontFamily: "DMSans_400Regular", color: muted },
    priceVal: { fontSize: 14.5, fontFamily: "DMSans_600SemiBold", color: ink },
    totalLabel: { flex: 1, fontSize: 16, fontFamily: "DMSans_700Bold", color: ink },
    totalVal: { fontSize: 19, fontFamily: "DMSans_700Bold", color: isDark ? gold : primary },
    promoInputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    promoInput: { flex: 1, height: 48, backgroundColor: surface, borderRadius: 999, paddingHorizontal: 18, fontSize: 14.5, fontFamily: "DMSans_500Medium", color: ink, borderWidth: 1, borderColor: border, letterSpacing: 0.4 },
    promoApplyBtn: { height: 48, paddingHorizontal: 22, borderRadius: 999, backgroundColor: primary, alignItems: "center", justifyContent: "center" },
    promoApplyText: { fontSize: 14, fontFamily: "DMSans_700Bold", color: "#FFFFFF", letterSpacing: 0.2 },
    promoErrorText: { fontSize: 12, fontFamily: "DMSans_400Regular", color: C.error, marginTop: 8 },
    promoAppliedCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: isDark ? "rgba(52, 211, 153, 0.12)" : "rgba(46, 125, 50, 0.08)", borderRadius: 18, padding: 14, borderWidth: 1, borderColor: isDark ? "rgba(52, 211, 153, 0.28)" : "rgba(46, 125, 50, 0.20)" },
    promoSuccessBadge: { width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? "rgba(52, 211, 153, 0.16)" : "rgba(46, 125, 50, 0.12)", alignItems: "center", justifyContent: "center" },
    promoAppliedLeft: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 },
    promoAppliedInfo: { flex: 1 },
    promoAppliedCode: { fontSize: 14.5, fontFamily: "DMSans_700Bold", color: ink, letterSpacing: 0.4 },
    promoAppliedLabel: { fontSize: 12, fontFamily: "DMSans_400Regular", color: "#34D399", marginTop: 2 },
    termsBox: { marginTop: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(94,53,177,0.04)", borderWidth: 1, borderColor: border },
    termsTitle: { fontSize: 11.5, fontFamily: "DMSans_600SemiBold", color: ink, marginBottom: 2 },
    termsText: { fontSize: 11.5, lineHeight: 16, fontFamily: "DMSans_400Regular", color: muted },
    offersHint: { fontSize: 12, fontFamily: "DMSans_500Medium", color: muted, marginBottom: 8 },
    offerCard: {
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 18,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: isDark ? "rgba(167, 139, 250, 0.34)" : "rgba(94, 53, 177, 0.24)",
      backgroundColor: surface,
      minWidth: 165,
      maxWidth: 220,
    },
    offerCardSelected: {
      borderStyle: "solid",
      borderColor: primary,
      backgroundColor: selectedBg,
      borderWidth: 1.5,
    },
    offerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
    offerPctText: { fontSize: 11.5, fontFamily: "DMSans_700Bold", letterSpacing: 0.3 },
    offerTitleText: { fontSize: 13, fontFamily: "DMSans_600SemiBold", color: ink },
    offerSaveText: { fontSize: 11.5, fontFamily: "DMSans_500Medium", color: "#34D399", marginTop: 3 },
    cancellationBanner: { flexDirection: "row", alignItems: "center", backgroundColor: C.successBg, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: C.successBg, marginBottom: 20 },
    cancelTextWrap: { flex: 1, marginLeft: 10 },
    cancelTitle: { fontSize: 13, fontFamily: "Oswald_700Bold", color: C.success, marginBottom: 2 },
    cancelSub: { fontSize: 11, color: C.success },
    bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: isDark ? "rgba(18, 16, 29, 0.96)" : "rgba(255, 255, 255, 0.96)", paddingHorizontal: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: border },
    mainBtn: {
      backgroundColor: primary,
      height: 54,
      borderRadius: 999,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.34,
      shadowRadius: 12,
      elevation: 6,
    },
    btnDisabled: { opacity: 0.48 },
    mainBtnText: { color: "#FFFFFF", fontSize: 15.5, fontFamily: "DMSans_700Bold", letterSpacing: 0.2 },
    checkoutBarRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 14,
    },
    checkoutTotalWrap: { justifyContent: "center" },
    checkoutTotalLabel: { fontSize: 11.5, fontFamily: "DMSans_500Medium", color: muted },
    checkoutTotalVal: { fontSize: 20, fontFamily: "DMSans_700Bold", color: isDark ? gold : ink, marginTop: 1 },
    checkoutBtn: {
      flex: 1,
      backgroundColor: primary,
      height: 52,
      borderRadius: 999,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.34,
      shadowRadius: 12,
      elevation: 6,
    },
    fullScreenLoader: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 50,
      elevation: 20,
      backgroundColor: isDark ? "rgba(12, 11, 19, 0.84)" : "rgba(248, 247, 251, 0.86)",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    loaderBadge: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.35 : 0.16,
      shadowRadius: 16,
      elevation: 8,
    },
    loadingBox: { padding: 40, alignItems: "center" },
    loadingText: { marginTop: 14, color: ink, fontSize: 14, fontFamily: "DMSans_600SemiBold" },
    successScreenWrapper: { flexGrow: 1, backgroundColor: bg, paddingHorizontal: 20, paddingTop: 30, paddingBottom: 30, alignItems: "center" },
    successHeader: { alignItems: "center", marginBottom: 24, marginTop: 10 },
    successTitle: { fontFamily: "Oswald_700Bold", fontSize: 24, color: ink, textAlign: "center", letterSpacing: 0.3, marginBottom: 6, marginTop: 20 },
    successSub: { fontSize: 13, color: C.muted, textAlign: "center", lineHeight: 20},
    successDetailsCard: { width: "100%", backgroundColor: isDark ? "#141416" : "#F6F5F7", borderRadius: 22, padding: 18, marginBottom: 20 },
    successServiceRow: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
    successServiceImg: { width: 50, height: 50, borderRadius: 10, marginRight: 12 },
    successServiceInfo: { flex: 1 },
    successServiceName: { fontSize: 15, fontFamily: "Oswald_700Bold", color: ink, marginBottom: 2 },
    successServiceDesc: { fontSize: 12, color: C.muted, marginBottom: 6 },
    successServiceMeta: { flexDirection: "row", alignItems: "center" },
    successServiceMetaText: { fontSize: 12, color: C.textSecondary, marginLeft: 4, fontFamily: "DMSans_500Medium" },
    successDivider: { height: 1, backgroundColor: border, marginVertical: 12 },
    successDetailRow: { flexDirection: "row", alignItems: "center" },
    successIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
    successDetailTextWrap: { flex: 1 },
    successDetailLabel: { fontSize: 12, fontFamily: "Oswald_600SemiBold", color: ink, marginBottom: 2 },
    successDetailValue: { fontSize: 13, color: C.textSecondary },
    successDetailSubValue: { fontSize: 12, color: C.muted, marginTop: 2 },
    copyBtn: { backgroundColor: isDark ? "rgba(255,255,255,0.06)" : C.lifted, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    copyBtnText: { color: C.main, fontSize: 11, fontFamily: "Oswald_600SemiBold" },
    viewBookingsBtn: { width: "100%", height: 52, borderRadius: 26, backgroundColor: C.main, flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 12 },
    viewBookingsText: { fontSize: 15, fontFamily: "Oswald_700Bold", color: C.textLight },
    shareBtn: { width: "100%", height: 52, borderRadius: 26, backgroundColor: isDark ? "#1C1C1E" : "#F3F2F5", flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 30 },
    shareBtnText: { fontSize: 15, fontFamily: "Oswald_700Bold", color: C.main },
    successFooter: { alignItems: "center", marginTop: "auto" },
    leafCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: isDark ? "rgba(255,96,130,0.12)" : C.lifted, alignItems: "center", justifyContent: "center", marginBottom: 8 },
    footerQuote: { fontSize: 12, color: C.main, textAlign: "center", fontFamily: "DMSans_500Medium", lineHeight: 16, marginBottom: 10 },
    heartRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", opacity: 0.5 },
    heartLine: { width: 24, height: 1, backgroundColor: C.main }
  });
}

