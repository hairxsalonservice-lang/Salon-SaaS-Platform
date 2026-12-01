import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Platform, StatusBar, TextInput, Share } from 'react-native';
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

export default function BookingScreen({ salon, branch, service, selectedServices, goBack, navigate }) {
  const { isAuthenticated, user } = useAuth();
  const { isDark } = useTheme();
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
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [conflictModalVisible, setConflictModalVisible] = useState(false);
  const [conflictData, setConflictData] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(null);
  const [availableOffers, setAvailableOffers] = useState([]);
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);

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
        const eligible = offers
          .filter((o) => Number(o.discountPercentage) > 0)
          .sort((a, b) => Number(b.discountPercentage) - Number(a.discountPercentage));
        setAvailableOffers(eligible);
        const salonSpecific = eligible.filter((o) => Boolean(o.salonId));
        if (salonSpecific.length > 0) {
          const best = salonSpecific[0];
          const pct = Math.min(90, Number(best.discountPercentage));
          const disc = Math.round((rawTotalPrice * pct) / 100);
          setPromoApplied((prev) =>
            prev
              ? prev
              : {
                  code: best.promoCode || 'SALON OFFER',
                  discount: disc,
                  label: `${pct}% off (${best.title})`,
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

  const handleApplyPromo = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return;
    setPromoError('');
    setPromoLoading(true);
    try {
      const salonId = salon?._id || salon?.id || null;
      const res = await browseService.validateOffer({
        promoCode: code,
        salonId,
        totalAmount: rawTotalPrice,
      });
      const data = res?.data;
      if (data && data.discountAmount > 0) {
        setPromoApplied({
          code: data.promoCode || code,
          discount: data.discountAmount,
          label: `${data.discountPercentage}% off (${data.title})`,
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
    const pct = Math.min(90, Number(offer.discountPercentage) || 0);
    if (pct <= 0) return;
    const disc = Math.round((rawTotalPrice * pct) / 100);
    setPromoApplied({
      code: offer.promoCode || 'SALON OFFER',
      discount: disc,
      label: `${pct}% off (${offer.title})`,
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
      setSelectedSlot(null);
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
        setSlots(filteredSlots);
      } catch (err) {
        if (!cancelled) setSlots([]);
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    };
    fetchSlots();
    return () => { cancelled = true; };
  }, [branch, selectedDate, selectedStaff]);

  const handleConfirmBooking = async () => {
    setErrorMessage(null);
    if (!isAuthenticated) {
      if (navigate) {
        navigate('Login', { redirectTo: 'Booking', redirectData: { salon, branch, service, selectedServices: allServices } });
      }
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

      await appointmentService.bookAppointment({
        slotId,
        serviceId,
        serviceIds,
        customerNotes: '',
        guests: 1,
        ...(promoApplied?.bannerId ? { offerId: promoApplied.bannerId } : {}),
        ...(promoApplied?.code && !promoApplied?.isAuto ? { promoCode: promoApplied.code } : {}),
      });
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

  const styles = React.useMemo(() => getStyles(isDark), [isDark]);



  const primarySvc = allServices[0] || {};
  const branchName = branch?.name || salon?.name || "Royal Cut Luxury Salon & Spa";
  const branchAddress = branch?.address?.city || branch?.address?.street || "Brahmapur Main Road";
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

  const rating = ratingStr;
  const distance = branch?.distance ? ` • ${branch.distance} km` : salon?.distance ? ` • ${salon.distance} km` : " • 1.2 km";

  const formattedDate = new Date(selectedDate).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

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
                  ${primarySvc.name || "Haircut & Styling"}
                  <div class="value-sub">${totalDurationMinutes} mins • ${paiseToINR(finalTotal)}</div>
                </div>
              </div>
              <div class="row">
                <div class="label">Date & Time</div>
                <div class="value">${formattedDate} • ${selectedSlot?.startTime || '10:30 AM'}</div>
              </div>
              <div class="row">
                <div class="label">Location</div>
                <div class="value">
                  ${branchName}
                  <div class="value-sub">${branchAddress}</div>
                </div>
              </div>
              <div class="row">
                <div class="label">Stylist</div>
                <div class="value">${selectedStaff?.name || "Any Available"}</div>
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
              <Text style={styles.successDetailValue}>#BG{Math.floor(100000 + Math.random() * 900000)}</Text>
            </View>
            <TouchableOpacity style={styles.copyBtn}>
              <Text style={styles.copyBtnText}>Copy</Text>
            </TouchableOpacity>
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
      <ErrorCardModal visible={!!errorMessage} title="Booking Notice" message={errorMessage} onClose={() => setErrorMessage(null)} />
      <ConflictModal visible={conflictModalVisible} conflictData={conflictData} onClose={() => setConflictModalVisible(false)} onViewAppointments={() => { setConflictModalVisible(false); if (navigate) navigate('Bookings'); }} />
      <VerifyEmailModal visible={showVerifyModal} email={user?.email} onClose={() => setShowVerifyModal(false)} onVerified={() => setShowVerifyModal(false)} />

      <View style={[styles.header, { paddingTop: topInset }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => step === 2 ? setStep(1) : goBack()}>
          <Ionicons name="arrow-back" size={24} color={C.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>{step === 1 ? "Select Date & Time" : "Booking Summary"}</Text>
        <Text style={styles.pageSubTitle}>
          {step === 1 ? "Choose your preferred date and time for the appointment" : "Review your booking details before confirming"}
        </Text>

        <View style={styles.salonCard}>
          <Image source={salon?.coverImage || salon?.images?.[0] || 'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=500'} style={styles.salonImg} contentFit="cover" placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }} transition={300} />
          <View style={styles.salonInfo}>
            <Text style={styles.salonName} numberOfLines={1}>{branchName}</Text>
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={12} color={C.warning} />
              <Text style={styles.ratingTxt}>{rating} ({formattedReviews} reviews)</Text>
            </View>
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={12} color={C.muted} />
              <Text style={styles.locationTxt} numberOfLines={1}>{branchAddress}{distance}</Text>
            </View>
          </View>
        </View>

        {step === 1 ? (
          <>
            <View style={styles.serviceCard}>
              <View style={styles.svcIconWrap}><Ionicons name="cut-outline" size={20} color={C.main} /></View>
              <View style={styles.svcInfo}>
                <Text style={styles.svcName} numberOfLines={1}>{primarySvc.name || "Haircut - Classic"}</Text>
                <Text style={styles.svcSub}>{totalDurationMinutes} mins · Stylist: {selectedStaff?.name || "Any"}</Text>
              </View>
              <Text style={styles.svcPrice}>{paiseToINR(rawTotalPrice)}</Text>
            </View>

            {/* Stylist Picker */}
            {staffList.length > 0 && (
              <View style={{ marginBottom: 24 }}>
                <Text style={styles.sectionTitle}>Select Stylist</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
                  <TouchableOpacity
                    style={[styles.stylistChip, !selectedStaff && styles.stylistChipSelected]}
                    onPress={() => setSelectedStaff(null)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.stylistAvatar, !selectedStaff && styles.stylistAvatarSelected]}>
                      <Ionicons name="people" size={16} color={!selectedStaff ? "#FFFFFF" : C.muted} />
                    </View>
                    <Text style={[styles.stylistName, !selectedStaff && styles.stylistNameSelected]}>Any</Text>
                  </TouchableOpacity>
                  {staffList.map((staff) => {
                    const isSelected = selectedStaff?._id === staff._id;
                    const initial = (staff.name || "S").charAt(0).toUpperCase();
                    return (
                      <TouchableOpacity
                        key={staff._id}
                        style={[styles.stylistChip, isSelected && styles.stylistChipSelected]}
                        onPress={() => setSelectedStaff(staff)}
                        activeOpacity={0.7}
                      >
                        {staff.avatar || staff.photoUrl ? (
                          <Image source={staff.avatar || staff.photoUrl} style={[styles.stylistAvatarImg, isSelected && styles.stylistAvatarSelected]} contentFit="cover" />
                        ) : (
                          <View style={[styles.stylistAvatar, isSelected && styles.stylistAvatarSelected]}>
                            <Text style={[styles.stylistInitial, isSelected && { color: "#FFFFFF" }]}>{initial}</Text>
                          </View>
                        )}
                        <Text style={[styles.stylistName, isSelected && styles.stylistNameSelected]} numberOfLines={1}>{staff.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {loadingSlots ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={C.main} />
                <Text style={styles.loadingText}>Fetching available time slots…</Text>
              </View>
            ) : (
              <SlotPicker slots={slots} selectedSlot={selectedSlot} serviceDurationMinutes={totalDurationMinutes} onSelectSlot={setSelectedSlot} selectedDate={selectedDate} onSelectDate={setSelectedDate} workingHours={branch?.workingHours} />
            )}
          </>
        ) : (
          <>
            <View style={styles.summarySection}>
              <Text style={styles.sectionTitle}>Booking Details</Text>
              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <Ionicons name="albums-outline" size={16} color={C.main} style={styles.summaryIcon} />
                  <Text style={styles.summaryLabel}>Service</Text>
                  <View style={styles.summaryValWrap}>
                    <Text style={styles.summaryVal}>{primarySvc.name || "Haircut - Classic"}</Text>
                    <Text style={styles.summaryValSub}>{totalDurationMinutes} mins</Text>
                  </View>
                </View>
                <View style={styles.summaryRow}>
                  <Ionicons name="calendar-outline" size={16} color={C.main} style={styles.summaryIcon} />
                  <Text style={styles.summaryLabel}>Date</Text>
                  <Text style={styles.summaryVal}>{formattedDate}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Ionicons name="time-outline" size={16} color={C.main} style={styles.summaryIcon} />
                  <Text style={styles.summaryLabel}>Time</Text>
                  <Text style={styles.summaryVal}>{selectedSlot?.startTime || '10:00 AM'} - {selectedSlot?.endTime || '10:30 AM'}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Ionicons name="person-outline" size={16} color={C.main} style={styles.summaryIcon} />
                  <Text style={styles.summaryLabel}>Stylist</Text>
                  <Text style={styles.summaryVal}>{selectedStaff?.name || "Any Available"}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Ionicons name="location-outline" size={16} color={C.main} style={styles.summaryIcon} />
                  <Text style={styles.summaryLabel}>Salon Address</Text>
                  <View style={styles.summaryValWrap}>
                    <Text style={styles.summaryVal}>{branchName}</Text>
                    <Text style={styles.summaryValSub}>{branchAddress}</Text>
                  </View>
                </View>
                {promoApplied && (
                  <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
                    <Ionicons name="pricetag-outline" size={16} color={C.success} style={styles.summaryIcon} />
                    <Text style={styles.summaryLabel}>Applied Offer</Text>
                    <View style={styles.summaryValWrap}>
                      <Text style={[styles.summaryVal, { color: C.success }]}>{promoApplied.code}</Text>
                      <Text style={styles.summaryValSub}>
                        {promoApplied.label} (−{paiseToINR(promoApplied.discount)})
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            </View>

            {/* Promo Code */}
            <View style={styles.summarySection}>
              <Text style={styles.sectionTitle}>Promo Code</Text>
              {promoApplied ? (
                <View>
                  <View style={styles.promoAppliedCard}>
                    <View style={styles.promoAppliedLeft}>
                      <Ionicons name="pricetag" size={18} color={C.success} />
                      <View style={styles.promoAppliedInfo}>
                        <Text style={styles.promoAppliedCode}>{promoApplied.code}</Text>
                        <Text style={styles.promoAppliedLabel}>{promoApplied.label} — You save {paiseToINR(promoApplied.discount)}</Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={handleRemovePromo} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Ionicons name="close-circle" size={20} color={C.muted} />
                    </TouchableOpacity>
                  </View>
                  <View
                    style={{
                      marginTop: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '600', color: C.ink, marginBottom: 2 }}>
                      Terms &amp; Conditions
                    </Text>
                    <Text style={{ fontSize: 11, lineHeight: 16, color: C.muted }}>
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
                    placeholderTextColor={C.muted}
                    value={promoCode}
                    onChangeText={(t) => { setPromoCode(t); setPromoError(''); }}
                    autoCapitalize="characters"
                    returnKeyType="done"
                    onSubmitEditing={handleApplyPromo}
                  />
                  <TouchableOpacity
                    style={[styles.promoApplyBtn, (!promoCode.trim() || promoLoading) && { opacity: 0.5 }]}
                    onPress={handleApplyPromo}
                    disabled={!promoCode.trim() || promoLoading}
                    activeOpacity={0.8}
                  >
                    {promoLoading ? (
                      <ActivityIndicator size="small" color={C.textLight} />
                    ) : (
                      <Text style={styles.promoApplyText}>Apply</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
              {promoError ? <Text style={styles.promoErrorText}>{promoError}</Text> : null}
              {availableOffers.length > 0 && (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ fontSize: 11.5, color: C.muted, marginBottom: 8 }}>
                    Available promo codes &amp; offers:
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {availableOffers.map((offer) => {
                      const pct = Math.min(90, Number(offer.discountPercentage) || 0);
                      const savings = Math.round((rawTotalPrice * pct) / 100);
                      const isSelected = promoApplied?.bannerId === offer._id;
                      return (
                        <TouchableOpacity
                          key={offer._id}
                          onPress={() => handleSelectOffer(offer)}
                          activeOpacity={0.85}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: isSelected ? C.main : C.border,
                            backgroundColor: isSelected
                              ? isDark
                                ? 'rgba(255, 122, 154, 0.14)'
                                : 'rgba(255, 96, 130, 0.08)'
                              : C.surface,
                            minWidth: 155,
                            maxWidth: 210,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                            <Text style={{ fontSize: 11, fontFamily: 'Oswald_700Bold', color: C.main }}>
                              {pct}% OFF{offer.promoCode ? ` • ${offer.promoCode}` : ''}
                            </Text>
                            {isSelected && (
                              <Ionicons name="checkmark-circle" size={14} color={C.main} />
                            )}
                          </View>
                          <Text style={{ fontSize: 12.5, fontWeight: '600', color: C.ink }} numberOfLines={1}>
                            {offer.title}
                          </Text>
                          <Text style={{ fontSize: 11, color: C.success, marginTop: 2 }}>
                            Save {paiseToINR(savings)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* Price Details */}
            <View style={styles.summarySection}>
              <Text style={styles.sectionTitle}>Price Details</Text>
              <View style={styles.summaryCard}>
                <View style={[styles.summaryRow, { borderBottomWidth: 0, paddingBottom: 4 }]}>
                  <Text style={styles.priceLabel}>Service Price</Text>
                  <Text style={styles.priceVal}>{paiseToINR(rawTotalPrice)}</Text>
                </View>
                {discountAmount > 0 && (
                  <View style={[styles.summaryRow, { borderBottomWidth: 0, paddingBottom: 4, paddingTop: 4 }]}>
                    <Text style={[styles.priceLabel, { color: C.success }]}>
                      Promo Discount ({promoApplied?.code || 'OFFER'})
                    </Text>
                    <Text style={[styles.priceVal, { color: C.success }]}>−{paiseToINR(discountAmount)}</Text>
                  </View>
                )}
                <View style={[styles.summaryRow, { borderBottomWidth: 1, borderBottomColor: C.border, paddingBottom: 12, paddingTop: 4 }]}>
                  <Text style={styles.priceLabel}>Platform Fee <Ionicons name="information-circle-outline" size={12} color={C.muted} /></Text>
                  <Text style={styles.priceVal}>₹0</Text>
                </View>
                <View style={[styles.summaryRow, { borderBottomWidth: 0, paddingTop: 12 }]}>
                  <Text style={styles.totalLabel}>Total Amount</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {discountAmount > 0 && (
                      <Text style={{ fontSize: 13, color: C.muted, textDecorationLine: 'line-through' }}>
                        {paiseToINR(rawTotalPrice)}
                      </Text>
                    )}
                    <Text style={styles.totalVal}>{paiseToINR(finalTotal)}</Text>
                  </View>
                </View>
                {discountAmount > 0 && (
                  <View
                    style={{
                      marginTop: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      backgroundColor: isDark ? 'rgba(102, 187, 106, 0.14)' : 'rgba(46, 125, 50, 0.08)',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="sparkles-outline" size={14} color={C.success} />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: C.success }}>
                      You save {paiseToINR(discountAmount)} with {promoApplied?.code || 'this offer'}
                    </Text>
                  </View>
                )}
              </View>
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
          <TouchableOpacity 
            style={[styles.mainBtn, submitting && styles.btnDisabled]} 
            disabled={submitting} 
            onPress={handleConfirmBooking}
          >
            {submitting ? (
              <ActivityIndicator color={C.textLight} size="small" />
            ) : (
              <Text style={styles.mainBtnText}>Book Now</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function getStyles(isDark = false) {
  const bg = isDark ? "#0A0A0A" : C.bg;
  const surface = isDark ? "#141414" : C.surface;
  const cardBg = isDark ? "#1A1A1A" : C.textLight;
  const border = isDark ? "rgba(255,255,255,0.06)" : C.border;
  const ink = isDark ? "#F5F3F4" : C.ink;

  return StyleSheet.create({
    container: { flex: 1, backgroundColor: bg },
    header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingBottom: 10, backgroundColor: bg },
    backBtn: { width: 36, height: 36, justifyContent: "center" },
    contentContainer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 140 },
    pageTitle: { fontFamily: "Oswald_700Bold", fontSize: 26, color: ink, letterSpacing: 0.3, marginBottom: 4 },
    pageSubTitle: { fontSize: 13, fontFamily: "DMSans_400Regular", color: C.muted, marginBottom: 24, lineHeight: 18},
    salonCard: { flexDirection: "row", backgroundColor: isDark ? "#141416" : "#F6F5F7", borderRadius: 20, padding: 14, marginBottom: 16 },
    salonImg: { width: 60, height: 60, borderRadius: 12, marginRight: 12 },
    salonInfo: { flex: 1, justifyContent: "center" },
    salonName: { fontSize: 15, fontFamily: "Oswald_700Bold", color: ink, marginBottom: 4 },
    ratingRow: { flexDirection: "row", alignItems: "center", marginBottom: 2 },
    ratingTxt: { fontSize: 12, color: "#666", marginLeft: 4, fontFamily: "DMSans_500Medium" },
    locationRow: { flexDirection: "row", alignItems: "center" },
    locationTxt: { fontSize: 12, color: C.muted, marginLeft: 4 },
    serviceCard: { flexDirection: "row", alignItems: "center", backgroundColor: isDark ? "#141416" : "#F6F5F7", borderRadius: 20, padding: 16, marginBottom: 24 },
    stylistChip: { alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: isDark ? "#141416" : "#F6F5F7", minWidth: 72 },
    stylistChipSelected: { backgroundColor: isDark ? "rgba(255,96,130,0.16)" : C.crimsonTint, borderColor: C.main },
    stylistAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? "rgba(255,255,255,0.08)" : C.lifted, alignItems: "center", justifyContent: "center", marginBottom: 6 },
    stylistAvatarImg: { width: 40, height: 40, borderRadius: 20, marginBottom: 6 },
    stylistAvatarSelected: { backgroundColor: C.main },
    stylistInitial: { fontSize: 15, fontFamily: "Oswald_700Bold", color: isDark ? "#AAA" : C.muted },
    stylistName: { fontSize: 11, fontFamily: "DMSans_500Medium", color: isDark ? "#999" : C.muted, textAlign: "center", maxWidth: 64 },
    stylistNameSelected: { color: C.main, fontFamily: "Oswald_600SemiBold" },
    svcIconWrap: { width: 44, height: 44, borderRadius: 12, backgroundColor: isDark ? "rgba(255,96,130,0.12)" : C.crimsonTint, alignItems: "center", justifyContent: "center", marginRight: 12 },
    svcInfo: { flex: 1, flexShrink: 1, paddingRight: 8 },
    svcName: { fontSize: 15, fontFamily: "Oswald_600SemiBold", color: ink, marginBottom: 2 },
    svcSub: { fontSize: 12, color: C.muted },
    svcPrice: { fontSize: 15, fontFamily: "Oswald_700Bold", color: ink, flexShrink: 0 },
    summarySection: { marginBottom: 24 },
    sectionTitle: { fontFamily: "Oswald_600SemiBold", fontSize: 16, color: ink, letterSpacing: 0.3, marginBottom: 12 },
    summaryCard: { backgroundColor: isDark ? "#141416" : "#F6F5F7", borderRadius: 20, padding: 16 },
    summaryRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.lifted },
    summaryIcon: { width: 24, marginTop: 2 },
    summaryLabel: { flex: 1, fontSize: 14, color: C.muted, marginTop: 1 },
    summaryValWrap: { flex: 2, alignItems: "flex-end" },
    summaryVal: { fontSize: 14, fontFamily: "Oswald_600SemiBold", color: ink, textAlign: "right" },
    summaryValSub: { fontSize: 12, color: C.muted, marginTop: 2, textAlign: "right" },
    priceLabel: { flex: 1, fontSize: 14, color: C.muted },
    priceVal: { fontSize: 15, fontFamily: "Oswald_600SemiBold", color: ink },
    totalLabel: { flex: 1, fontSize: 16, fontFamily: "Oswald_700Bold", color: ink },
    totalVal: { fontSize: 18, fontFamily: "Oswald_700Bold", color: ink },
    promoInputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    promoInput: { flex: 1, height: 48, backgroundColor: surface, borderRadius: 12, paddingHorizontal: 16, fontSize: 15, fontFamily: "DMSans_500Medium", color: ink, borderWidth: 1, borderColor: border, letterSpacing: 0.5 },
    promoApplyBtn: { height: 48, paddingHorizontal: 22, borderRadius: 12, backgroundColor: C.main, alignItems: "center", justifyContent: "center" },
    promoApplyText: { fontSize: 15, fontFamily: "Oswald_600SemiBold", color: C.textLight, letterSpacing: 0.3 },
    promoErrorText: { fontSize: 12, fontFamily: "DMSans_400Regular", color: C.error, marginTop: 8 },
    promoAppliedCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: C.successBg, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "rgba(46,125,50,0.15)" },
    promoAppliedLeft: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 },
    promoAppliedInfo: { flex: 1 },
    promoAppliedCode: { fontSize: 15, fontFamily: "Oswald_700Bold", color: ink, letterSpacing: 0.5 },
    promoAppliedLabel: { fontSize: 12, fontFamily: "DMSans_400Regular", color: C.success, marginTop: 2 },
    cancellationBanner: { flexDirection: "row", alignItems: "center", backgroundColor: C.successBg, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: C.successBg, marginBottom: 20 },
    cancelTextWrap: { flex: 1, marginLeft: 10 },
    cancelTitle: { fontSize: 13, fontFamily: "Oswald_700Bold", color: C.success, marginBottom: 2 },
    cancelSub: { fontSize: 11, color: C.success },
    bottomBar: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: bg, paddingHorizontal: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: border },
    mainBtn: { backgroundColor: C.main, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center" },
    btnDisabled: { opacity: 0.5 },
    mainBtnText: { color: C.textLight, fontSize: 16, fontFamily: "Oswald_600SemiBold" },
    loadingBox: { padding: 40, alignItems: "center" },
    loadingText: { marginTop: 12, color: C.muted, fontSize: 14 },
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

