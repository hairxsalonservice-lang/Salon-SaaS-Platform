// src/screen/homeScreen.jsx
import React, { useEffect, useState, useCallback, useRef, memo } from "react";
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
  Dimensions,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path as SvgPath } from "react-native-svg";
import DistrictAmbientAura from "../components/DistrictAmbientAura";
import DistrictCategoryIcon from "../components/DistrictCategoryIcon";
import { C, S, FS, FW, FF, R, TYPO, PLATFORM_RADIUS, PLATFORM_SPACING, getPlatformCardStyle } from "../theme";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import { Ionicons } from "@expo/vector-icons";
import SalonCard from "../components/SalonCard";
import * as Location from "expo-location";
import Constants, { ExecutionEnvironment } from "expo-constants";
import PermissionPromptModal from "../components/PermissionPromptModal";
import LocationPickerModal from "../components/LocationPickerModal";
import InteractiveMapModal from "../components/InteractiveMapModal";
import ComingSoonLocation from "../components/ComingSoonLocation";
import { browseService } from "../services/browseService";
import { customerService } from "../services/customerService";
import { useAuth } from "../context/AuthContext";
import { storage } from "../services/storage";
import { cleanCityName, getCurrentLocation } from "../services/locationService";
import { useLocationStore } from "../store/useLocationStore";
import { socketClient } from "../services/socketClient";

const isExpoGo = Constants?.executionEnvironment === ExecutionEnvironment?.StoreClient;
let Notifications = null;
if (!isExpoGo) {
  try {
    Notifications = require("expo-notifications");
  } catch (e) { }
}


const SalonCarousel = memo(({ salons, onSalonPress, styles }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={styles.horizontalCarousel}
    contentContainerStyle={{ paddingLeft: S.md, paddingRight: S.xs }}
  >
    {salons.map((salon, idx) => (
      <SalonCard key={salon._id || salon.id} salon={salon} isHorizontal={true} index={idx} onPress={onSalonPress} />
    ))}
  </ScrollView>
));

const SalonVerticalList = memo(({ salons, onSalonPress, styles }) => (
  <View style={styles.verticalList}>
    {salons.map((salon, idx) => (
      <SalonCard key={`full_${salon._id || salon.id}`} salon={salon} isHorizontal={false} index={idx + 2} onPress={onSalonPress} />
    ))}
  </View>
));

const BANNER_AUTO_ADVANCE_MS = 4500;

const BannerDot = memo(({ active, activeColor, inactiveColor }) => {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [active, progress]);

  return (
    <Animated.View
      style={{
        height: 6,
        borderRadius: 3,
        width: progress.interpolate({ inputRange: [0, 1], outputRange: [6, 20] }),
        backgroundColor: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [inactiveColor, activeColor],
        }),
      }}
    />
  );
});

const GLOBAL_SALON_CACHE = {};
const GLOBAL_BANNER_CACHE = {};

function getSalonRating(s) {
  if (!s) return 0;
  if (typeof s.rating === "number" && s.rating > 0) return s.rating;
  if (typeof s.rating === "object" && s.rating !== null) {
    return s.rating.avgScore || s.rating.average || s.rating.score || s.rating.avg || 4.8;
  }
  return s.avgScore || s.avgRating || 4.8;
}

const FALLBACK_BANNER_IMAGE =
  "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?q=80&w=1000&fit=crop&fm=jpg";

function getSalonReviewCount(s) {
  if (!s) return 0;
  const r = typeof s.rating === "object" && s.rating !== null ? s.rating : null;
  const count = s.totalReviews ?? s.reviewCount ?? s.reviewsCount ?? r?.totalReviews ?? r?.reviewsCount ?? r?.count ?? 0;
  return Number.isFinite(Number(count)) ? Number(count) : 0;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getSalonDistance(s, userLocation = null) {
  if (!s) return Infinity;
  const raw = s.distance ?? s.distanceKm;
  const num = typeof raw === "string" ? parseFloat(raw) : Number(raw);
  if (Number.isFinite(num) && num >= 0) return num;

  const uLat = Number(userLocation?.latitude);
  const uLng = Number(userLocation?.longitude);
  if (!Number.isFinite(uLat) || !Number.isFinite(uLng)) return Infinity;

  const branches = Array.isArray(s.branches) ? s.branches : [];
  let minKm = Infinity;
  for (const b of branches) {
    const coords = b?.address?.coordinates || b?.coordinates;
    const bLat = Number(coords?.lat ?? coords?.latitude);
    const bLng = Number(coords?.lng ?? coords?.longitude);
    if (Number.isFinite(bLat) && Number.isFinite(bLng)) {
      const km = haversineKm(uLat, uLng, bLat, bLng);
      if (km < minKm) minKm = km;
    }
  }
  return minKm;
}

function getSalonStartingPrice(s) {
  if (!s) return Infinity;
  const raw = s.startingPrice ?? s.minServicePrice ?? s.serviceSummary?.priceRange?.min;
  const num = typeof raw === "string" ? parseFloat(raw.replace(/[^0-9.]/g, "")) : Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : Infinity;
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return null;
  let cleaned = url.trim();
  if (!cleaned.startsWith("http://") && !cleaned.startsWith("https://")) return null;

  if (cleaned.includes("images.unsplash.com")) {
    cleaned = cleaned.replace(/auto=format&?/gi, "");
    if (!cleaned.includes("fm=jpg") && !cleaned.includes("format=jpg")) {
      cleaned += (cleaned.includes("?") ? "&" : "?") + "fm=jpg";
    }
  }

  return cleaned;
}


function HomeScreen({ navigate, onScroll }) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => buildStyles(theme, isDark), [theme, isDark]);
  const palette = React.useMemo(() => getPalette(theme, isDark), [theme, isDark]);
  const { user, isAuthenticated } = useAuth();
  const selectedCity = useLocationStore((state) => state.selectedCity);
  const locationDetails = useLocationStore((state) => state.locationDetails);
  const setSelectedCity = useLocationStore((state) => state.setSelectedCity);
  const initLocation = useLocationStore((state) => state.initLocation);
  const detectCurrentLocation = useLocationStore((state) => state.detectCurrentLocation);
  const initialCleanCity = cleanCityName(selectedCity || "Brahmapur");
  const initialSalons = GLOBAL_SALON_CACHE[initialCleanCity] || [];
  const initialBanners = GLOBAL_BANNER_CACHE[initialCleanCity] || [];
  const [salons, setSalons] = useState(initialSalons);
  const [banners, setBanners] = useState(initialBanners);
  const [failedBannerImgs, setFailedBannerImgs] = useState({});
  const [loading, setLoading] = useState(initialSalons.length === 0);

  // Restore cached banners from disk storage on startup for immediate display
  useEffect(() => {
    let isCancelled = false;
    (async () => {
      try {
        const saved = await storage.getItem(`@salon_banners_${initialCleanCity}`);
        if (saved && !isCancelled) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            GLOBAL_BANNER_CACHE[initialCleanCity] = parsed;
            setBanners((prev) => (prev.length === 0 ? parsed : prev));
          }
        }
      } catch (e) {}
    })();
    return () => { isCancelled = true; };
  }, [initialCleanCity]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [permissionModalType, setPermissionModalType] = useState(null); // "location" | "notification" | null
  const [permissionLoading, setPermissionLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Filter > 3 stars and sort by: highest rating -> review count -> nearest distance -> lowest starting price
  const topRatedSalons = React.useMemo(() => {
    return (salons || [])
      .filter((s) => getSalonRating(s) > 3.0)
      .sort((a, b) => {
        const ratingDiff = getSalonRating(b) - getSalonRating(a);
        if (ratingDiff !== 0) return ratingDiff;

        const reviewDiff = getSalonReviewCount(b) - getSalonReviewCount(a);
        if (reviewDiff !== 0) return reviewDiff;

        const distDiff = getSalonDistance(a, locationDetails) - getSalonDistance(b, locationDetails);
        if (distDiff !== 0) return distDiff;

        return getSalonStartingPrice(a) - getSalonStartingPrice(b);
      });
  }, [salons, locationDetails]);

  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const bannerScrollRef = React.useRef(null);
  const bannerIndexRef = React.useRef(0);
  const bannerAutoTimerRef = React.useRef(null);
  const bannerLoopResetRef = React.useRef(null);

  const displayBanners = React.useMemo(() => {
    return Array.isArray(banners) ? banners : [];
  }, [banners]);

  // Duplicate the first banner at the end so auto-advance can always move
  // forward, instead of scrolling backwards through every slide to wrap.
  const bannerSlides = React.useMemo(() => {
    if (displayBanners.length <= 1) return displayBanners;
    return [...displayBanners, displayBanners[0]];
  }, [displayBanners]);

  const setBannerIndex = useCallback((index) => {
    bannerIndexRef.current = index;
    setActiveBannerIndex(index);
  }, []);

  const clearBannerAutoAdvance = useCallback(() => {
    if (bannerAutoTimerRef.current) {
      clearTimeout(bannerAutoTimerRef.current);
      bannerAutoTimerRef.current = null;
    }
  }, []);

  const scheduleBannerAutoAdvance = useCallback(() => {
    clearBannerAutoAdvance();
    if (displayBanners.length <= 1) return;

    bannerAutoTimerRef.current = setTimeout(() => {
      const screenWidth = Dimensions.get("window").width;
      const nextSlide = bannerIndexRef.current + 1;
      setBannerIndex(nextSlide % displayBanners.length);
      bannerScrollRef.current?.scrollTo({ x: nextSlide * screenWidth, animated: true });
      scheduleBannerAutoAdvance();
    }, BANNER_AUTO_ADVANCE_MS);
  }, [clearBannerAutoAdvance, displayBanners.length, setBannerIndex]);

  const resetBannerLoop = useCallback(() => {
    if (!bannerScrollRef.current) return;
    setBannerIndex(0);
    bannerScrollRef.current.scrollTo({ x: 0, animated: false });
  }, [setBannerIndex]);

  const handleBannerScroll = useCallback(
    (event) => {
      if (displayBanners.length === 0) return;
      const screenWidth = Dimensions.get("window").width;
      const rawIndex = Math.round(event.nativeEvent.contentOffset.x / screenWidth);

      if (rawIndex >= 0) {
        const normalizedIndex = rawIndex % displayBanners.length;
        if (normalizedIndex !== bannerIndexRef.current) {
          setBannerIndex(normalizedIndex);
        }
      }

      // After settling on the duplicated first banner, jump back without animating.
      if (bannerLoopResetRef.current) clearTimeout(bannerLoopResetRef.current);
      if (rawIndex >= displayBanners.length) {
        bannerLoopResetRef.current = setTimeout(resetBannerLoop, 120);
      }
    },
    [displayBanners.length, resetBannerLoop, setBannerIndex]
  );

  const handleBannerDragStart = useCallback(() => {
    clearBannerAutoAdvance();
  }, [clearBannerAutoAdvance]);

  const handleBannerInteractionEnd = useCallback(
    (event) => {
      handleBannerScroll(event);
      scheduleBannerAutoAdvance();
    },
    [handleBannerScroll, scheduleBannerAutoAdvance]
  );

  useEffect(() => {
    if (bannerIndexRef.current >= displayBanners.length) {
      setBannerIndex(0);
      bannerScrollRef.current?.scrollTo({ x: 0, animated: false });
    }
    scheduleBannerAutoAdvance();

    return () => {
      clearBannerAutoAdvance();
      if (bannerLoopResetRef.current) clearTimeout(bannerLoopResetRef.current);
    };
  }, [displayBanners, scheduleBannerAutoAdvance, clearBannerAutoAdvance, setBannerIndex]);

  useEffect(() => {
    let active = true;
    const initLocationAndPermissions = async () => {
      try {
        await initLocation();

        // Check Location permission / GPS status
        try {
          const locPerm = await Location.getForegroundPermissionsAsync();
          if (!locPerm.granted && locPerm.canAskAgain) {
            if (active) setPermissionModalType("location");
          }
        } catch (e) { }

        // Check Notification permission
        try {
          if (Notifications) {
            const notifPerm = await Notifications.getPermissionsAsync();
            if (!notifPerm.granted && notifPerm.canAskAgain) {
              if (active) setPermissionModalType("notification");
            }
          }
        } catch (e) { }
      } catch (err) {
        console.warn("📍 [HOME] Auto-location detection fallback:", err.message);
      }
    };
    initLocationAndPermissions();
    return () => { active = false; };
  }, [initLocation]);

  const handleEnablePermission = async () => {
    setPermissionLoading(true);
    if (permissionModalType === "location") {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const geoResult = await getCurrentLocation();
          if (geoResult && geoResult.city) {
            const detectedCity = cleanCityName(geoResult.city);
            setSelectedCity(detectedCity);
            await storage.setItem("@user_selected_city", detectedCity);
          }
        }
      } catch (e) {
        console.warn("Location permission error:", e);
      }

      // Automatically move to Notification permission check if needed
      try {
        if (Notifications) {
          const notifPerm = await Notifications.getPermissionsAsync();
          if (!notifPerm.granted && notifPerm.canAskAgain) {
            setPermissionLoading(false);
            setPermissionModalType("notification");
            return;
          }
        }
      } catch (e) { }

      setPermissionModalType(null);
    } else if (permissionModalType === "notification") {
      try {
        if (Notifications) {
          await Notifications.requestPermissionsAsync();
        }
      } catch (e) {
        console.warn("Notification permission error:", e);
      }
      setPermissionModalType(null);
    }
    setPermissionLoading(false);
  };

  const handleSkipPermission = async () => {
    if (permissionModalType === "location") {
      try {
        if (Notifications) {
          const notifPerm = await Notifications.getPermissionsAsync();
          if (!notifPerm.granted && notifPerm.canAskAgain) {
            setPermissionModalType("notification");
            return;
          }
        }
      } catch (e) { }
      setPermissionModalType(null);
    } else {
      setPermissionModalType(null);
    }
  };

  const salonCacheRef = React.useRef({});
  const loadRequestIdRef = React.useRef(0);
  const prevCityRef = React.useRef(selectedCity);

  useEffect(() => {
    if (prevCityRef.current !== selectedCity) {
      prevCityRef.current = selectedCity;
      const cleanCity = cleanCityName(selectedCity);
      const cached = GLOBAL_SALON_CACHE[cleanCity] || salonCacheRef.current[cleanCity];
      if (cached && cached.length > 0) { setSalons(cached); setLoading(false); }
      else { setSalons([]); setLoading(true); }

      const cachedBanners = GLOBAL_BANNER_CACHE[cleanCity];
      if (cachedBanners && cachedBanners.length > 0) {
        setBanners(cachedBanners);
      } else {
        storage.getItem(`@salon_banners_${cleanCity}`).then((saved) => {
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed) && parsed.length > 0) {
                GLOBAL_BANNER_CACHE[cleanCity] = parsed;
                setBanners(parsed);
              }
            } catch (e) {}
          }
        }).catch(() => {});
      }
      setLoadError(null);
    }
  }, [selectedCity]);

  const loadData = useCallback(async (silent = false) => {
    const cleanCity = cleanCityName(selectedCity);
    const cachedList = GLOBAL_SALON_CACHE[cleanCity] || salonCacheRef.current[cleanCity] || [];
    const hasCachedData = cachedList.length > 0;
    // A slower response for a previously selected city must not overwrite the current one
    const requestId = ++loadRequestIdRef.current;
    const isStale = () => requestId !== loadRequestIdRef.current;
    try {
      setLoadError(null);
      if (!silent && !hasCachedData) setLoading(true);
      const salonParams = { city: cleanCity, limit: 100, bypassCache: true };
      if (Number.isFinite(locationDetails?.latitude) && Number.isFinite(locationDetails?.longitude)) {
        salonParams.lat = locationDetails.latitude;
        salonParams.lng = locationDetails.longitude;
      }
      const res = await browseService.getSalons(salonParams);
      const salonList = res.data?.salons || (Array.isArray(res.data) ? res.data : []);
      salonCacheRef.current[cleanCity] = salonList;
      GLOBAL_SALON_CACHE[cleanCity] = salonList;
      if (isStale()) return;
      setSalons(salonList);

      try {
        // Reuse client cache unless explicitly pulling to refresh
        const bannerRes = await browseService.getBanners({ city: cleanCity, bypassCache: false });
        const fetchedBanners =
          (Array.isArray(bannerRes?.data) ? bannerRes.data : null) ||
          (Array.isArray(bannerRes?.data?.data) ? bannerRes.data.data : null) ||
          (Array.isArray(bannerRes) ? bannerRes : null) ||
          [];
        if (fetchedBanners.length > 0) {
          GLOBAL_BANNER_CACHE[cleanCity] = fetchedBanners;
          storage.setItem(`@salon_banners_${cleanCity}`, JSON.stringify(fetchedBanners)).catch(() => {});
        }
        if (!isStale()) setBanners(fetchedBanners);
      } catch (e) {
        console.warn("Failed to fetch banners", e);
      }

      // Review prompts for completed visits are handled by the Bookings tab, which is mounted alongside this one
      if (isAuthenticated) {
        try {
          const unreadRes = await customerService.getUnreadCount();
          const count = unreadRes?.data?.unreadCount ?? unreadRes?.data?.count ?? 0;
          if (!isStale()) setUnreadCount(count);
        } catch (e) { }
      } else {
        setUnreadCount(0);
      }
    } catch (err) {
      if (isStale()) return;
      if (!hasCachedData) { setSalons([]); setLoadError(err.message || "Unable to connect"); }
    } finally {
      if (!isStale()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [selectedCity, isAuthenticated, locationDetails?.latitude, locationDetails?.longitude]);

  useEffect(() => {
    loadData(false);
  }, [selectedCity, isAuthenticated, loadData]);

  useEffect(() => {
    const cleanupSocket = socketClient.onAppointmentStatusChanged(({ appointment }) => {
      loadData(true);
    });
    return () => {
      if (typeof cleanupSocket === "function") cleanupSocket();
    };
  }, [loadData]);

  const onRefresh = useCallback(() => {
    triggerHaptic("light");
    setRefreshing(true);
    loadData(true);
  }, [loadData]);

  const handleSalonPress = useCallback((salon) => {
    if (navigate) navigate("SalonDetail", { salonId: salon._id || salon.id, salon });
  }, [navigate]);

  const handleSearchClick = useCallback(() => { if (navigate) navigate("Explore"); }, [navigate]);
  // Only track clicks for real DB banners — valid 24-char hex MongoDB ObjectIds.
  // Default placeholder banners (_id: "b-1", "b-2", "b-3") must NOT be sent to the API.
  const IS_OBJECT_ID = /^[a-f\d]{24}$/i;

  const handleBannerPress = useCallback((banner) => {
    if (!navigate) return;
    const bannerId = banner._id || banner.id;
    if (bannerId && IS_OBJECT_ID.test(bannerId)) {
      browseService.trackBannerClick(bannerId);
    }
    const resolvedSubtitle =
      typeof banner.subtitle === "function"
        ? banner.subtitle(selectedCity)
        : typeof banner.subtitle === "string"
        ? banner.subtitle
        : "";
    navigate("BannerDetail", {
      banner: { ...banner, subtitle: resolvedSubtitle },
    });
  }, [navigate, selectedCity]);
  const handleExplore = useCallback(() => { if (navigate) navigate("Explore"); }, [navigate]);
  const handleCitySelect = useCallback((city) => { setSelectedCity(city); storage.setItem("@user_selected_city", city); }, []);
  const handleLocationClose = useCallback(() => setLocationModalVisible(false), []);
  const handleLocationClick = useCallback(() => setLocationModalVisible(true), []);
  const handleSearchSubmit = useCallback((term) => { if (navigate) navigate("Explore", { search: term }); }, [navigate]);
  const isComingSoon = !loading && !loadError && salons.length === 0;

  return (
    <View style={styles.screen}>
      {/* Soft multi-layered District ambient radial lighting */}
      <DistrictAmbientAura isDark={isDark} height={460} variant="home" />
      <ScrollView
        style={styles.scroller}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.primary} colors={[palette.primary]} progressBackgroundColor={palette.surface} />}
      >
        {/* NEW HEADER */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={handleLocationClick} style={styles.headerLocation}>
            <Ionicons name="location" size={22} color={palette.primary} />
            <View style={{ marginLeft: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={styles.headerCityText}>{selectedCity}</Text>
                <Ionicons name="chevron-down" size={14} color={palette.body} style={{ marginLeft: 4 }} />
              </View>
              <Text style={styles.headerSubtitleText}>Your beauty destination</Text>
            </View>
          </TouchableOpacity>
          {!isComingSoon && (
            <TouchableOpacity style={styles.headerBellBtn} onPress={() => navigate && navigate("NotificationCenter")}>
              <Ionicons name="notifications-outline" size={22} color={palette.ink} />
              {unreadCount > 0 ? <View style={styles.headerBellBadge} /> : null}
            </TouchableOpacity>
          )}
        </View>

        {/* SEARCH BAR */}
        {!isComingSoon && (
          <TouchableOpacity style={styles.searchBar} onPress={handleSearchClick} activeOpacity={0.8}>
            <Ionicons name="search-outline" size={18} color={palette.muted} />
            <Text style={styles.searchPlaceholder}>Search salons, services…</Text>
          </TouchableOpacity>
        )}

        {/* HERO BANNER & CATEGORIES — Only shown when salons are available */}
        {!loading && (salons.length === 0 || loadError) ? null : (
          <>
            {/* HERO BANNER - AUTOMATIC SLIDE (Only shown if banners exist) */}
            {displayBanners.length > 0 ? (
              <View style={{ marginBottom: 18 }}>
                <ScrollView
                  ref={bannerScrollRef}
                  horizontal
                  pagingEnabled
                  bounces={false}
                  showsHorizontalScrollIndicator={false}
                  onScroll={handleBannerScroll}
                  onScrollBeginDrag={handleBannerDragStart}
                  onScrollEndDrag={handleBannerInteractionEnd}
                  onMomentumScrollEnd={handleBannerInteractionEnd}
                  scrollEventThrottle={16}
                  decelerationRate="fast"
                >
                  {bannerSlides.map((banner, idx) => {
                    const screenWidth = Dimensions.get("window").width;
                    const cardWidth = screenWidth - 32;
                    const titleText = banner.title || "";
                    let subText =
                      typeof banner.subtitle === "string"
                        ? banner.subtitle
                        : typeof banner.subtitle === "function"
                        ? banner.subtitle(selectedCity)
                        : "";
                    const tagText = banner.tag || banner.eyebrow || "";
                    const ctaText = banner.ctaText || "Book Now";

                    const bannerKey = banner._id || banner.id || String(idx);
                    const rawImg = banner.imageUrl || banner.image || banner.photoUrl;
                    const sanitizedImg = sanitizeImageUrl(rawImg);
                    const bannerImgUri =
                      sanitizedImg && !failedBannerImgs[bannerKey]
                        ? sanitizedImg
                        : FALLBACK_BANNER_IMAGE;

                    const baseGrad = isDark
                      ? ["#201442", "#150F2B", "#0F0C1D"]
                      : ["#392174", "#271654", "#1B0F3C"];
                    const fadeSolid = isDark ? "#150F2B" : "#271654";
                    const fadeMid = isDark ? "rgba(21, 15, 43, 0.84)" : "rgba(39, 22, 84, 0.84)";
                    const fadeClear = isDark ? "rgba(21, 15, 43, 0)" : "rgba(39, 22, 84, 0)";

                    return (
                      <View key={`banner-${idx}`} style={{ width: screenWidth, alignItems: "center" }}>
                        <TouchableOpacity
                          activeOpacity={0.92}
                          onPress={() => handleBannerPress(banner)}
                          style={[
                            styles.heroBannerContainer,
                            {
                              width: cardWidth,
                              height: 204,
                              marginBottom: 0,
                              marginHorizontal: 0,
                              position: "relative",
                              borderRadius: 24,
                              borderWidth: 1,
                              borderColor: isDark ? "rgba(186, 164, 255, 0.34)" : "rgba(138, 108, 255, 0.36)",
                              shadowColor: isDark ? "#7C5CFF" : "#4A2796",
                              shadowOffset: { width: 0, height: 12 },
                              shadowOpacity: isDark ? 0.34 : 0.22,
                              shadowRadius: 20,
                              elevation: 10,
                            },
                          ]}
                        >
                          {/* Deep District Velvet-Violet gradient canvas */}
                          <LinearGradient
                            colors={baseGrad}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFill}
                          />

                          {/* Right-side salon photo with soft horizontal melt into card surface */}
                          <View
                            style={{
                              position: "absolute",
                              top: 0,
                              right: 0,
                              bottom: 0,
                              width: Math.round(cardWidth * 0.56),
                              overflow: "hidden",
                            }}
                          >
                            <Image
                              source={{ uri: bannerImgUri }}
                              style={{ width: "100%", height: "100%" }}
                              contentFit="cover"
                              cachePolicy="memory-disk"
                              priority="high"
                              onError={(e) => {
                                if (sanitizedImg && !failedBannerImgs[bannerKey]) {
                                  console.warn("Banner image failed to load:", sanitizedImg, e?.error);
                                  setFailedBannerImgs((prev) => ({ ...prev, [bannerKey]: true }));
                                }
                              }}
                            />
                            <LinearGradient
                              colors={[fadeSolid, fadeMid, fadeClear]}
                              locations={[0, 0.36, 1]}
                              start={{ x: 0, y: 0.5 }}
                              end={{ x: 1, y: 0.5 }}
                              style={StyleSheet.absoluteFill}
                            />
                            <LinearGradient
                              colors={["rgba(16, 12, 32, 0.08)", "rgba(14, 10, 28, 0.42)"]}
                              style={StyleSheet.absoluteFill}
                            />
                          </View>

                          {/* Subtle top-left violet corner glow + delicate SVG silk arc */}
                          <LinearGradient
                            colors={["rgba(158, 124, 255, 0.26)", "rgba(158, 124, 255, 0)"]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 0.72, y: 0.72 }}
                            style={StyleSheet.absoluteFill}
                          />
                          <Svg
                            width="100%"
                            height="100%"
                            viewBox="0 0 360 204"
                            preserveAspectRatio="none"
                            style={StyleSheet.absoluteFill}
                            pointerEvents="none"
                          >
                            <SvgPath
                              d="M -20 155 Q 110 85 250 185"
                              stroke="rgba(216, 200, 255, 0.10)"
                              strokeWidth="1.2"
                              fill="none"
                            />
                            <SvgPath
                              d="M -10 175 Q 125 110 270 205"
                              stroke="rgba(245, 196, 81, 0.09)"
                              strokeWidth="1"
                              fill="none"
                            />
                          </Svg>

                          {/* Top specular glass highlight */}
                          <LinearGradient
                            colors={["rgba(255, 255, 255, 0.24)", "rgba(255, 255, 255, 0.04)", "transparent"]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ position: "absolute", top: 0, left: 16, right: 16, height: 1, zIndex: 5 }}
                          />

                          {/* Top-right Metallic Gold Discount Badge */}
                          {banner.discountPercentage ? (
                            <LinearGradient
                              colors={["#FFE28A", "#F5C451", "#DDA120"]}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={{
                                position: "absolute",
                                top: 14,
                                right: 14,
                                zIndex: 4,
                                paddingHorizontal: 10,
                                paddingVertical: 4,
                                borderRadius: 999,
                                flexDirection: "row",
                                alignItems: "center",
                                shadowColor: "#F5C451",
                                shadowOffset: { width: 0, height: 3 },
                                shadowOpacity: 0.4,
                                shadowRadius: 8,
                              }}
                            >
                              <Ionicons name="flash" size={10} color="#120E1E" style={{ marginRight: 3 }} />
                              <Text style={[styles.promoCodeBadgeText, { color: "#120E1E", letterSpacing: 0.6 }]}>
                                {banner.discountPercentage}% OFF
                              </Text>
                            </LinearGradient>
                          ) : null}

                          {/* Left Editorial Content Column */}
                          <View
                            style={{
                              flex: 1,
                              width: "65%",
                              zIndex: 3,
                              paddingVertical: 16,
                              paddingLeft: 18,
                              paddingRight: 8,
                              justifyContent: "space-between",
                            }}
                          >
                            {/* Eyebrow */}
                            <View style={{ flexDirection: "row", alignItems: "center" }}>
                              {banner.salonName || tagText ? (
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    backgroundColor: "rgba(124, 92, 255, 0.24)",
                                    borderWidth: 1,
                                    borderColor: "rgba(206, 190, 255, 0.30)",
                                    paddingHorizontal: 9,
                                    paddingVertical: 4,
                                    borderRadius: 999,
                                    maxWidth: "100%",
                                  }}
                                >
                                  <View
                                    style={{
                                      width: 5,
                                      height: 5,
                                      borderRadius: 2.5,
                                      backgroundColor: "#F5C451",
                                      marginRight: 6,
                                    }}
                                  />
                                  <Text
                                    style={{
                                      fontFamily: "DMSans_700Bold",
                                      fontSize: 10,
                                      letterSpacing: 0.9,
                                      color: "#EFE9FF",
                                    }}
                                    numberOfLines={1}
                                  >
                                    {(banner.salonName || tagText).toUpperCase()}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            {/* Headline & Subtitle */}
                            <View style={{ marginVertical: 4 }}>
                              {titleText ? (
                                <Text
                                  style={{
                                    fontFamily: "DMSans_700Bold",
                                    fontSize: 19.5,
                                    lineHeight: 23.5,
                                    letterSpacing: -0.35,
                                    color: "#FFFFFF",
                                    marginBottom: 4,
                                  }}
                                  numberOfLines={2}
                                >
                                  {titleText}
                                </Text>
                              ) : null}
                              {subText ? (
                                <Text
                                  style={{
                                    fontFamily: "DMSans_400Regular",
                                    fontSize: 12,
                                    lineHeight: 16.5,
                                    color: "rgba(228, 220, 255, 0.84)",
                                  }}
                                  numberOfLines={2}
                                >
                                  {subText}
                                </Text>
                              ) : null}
                            </View>

                            {/* Tactile Pearl Pill CTA with Violet Arrow Disc + Gold Promo Chip */}
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "nowrap" }}>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  backgroundColor: "#FFFFFF",
                                  paddingLeft: 13,
                                  paddingRight: 5,
                                  paddingVertical: 5,
                                  borderRadius: 999,
                                  shadowColor: "#B794FF",
                                  shadowOffset: { width: 0, height: 4 },
                                  shadowOpacity: 0.32,
                                  shadowRadius: 8,
                                }}
                              >
                                <Text
                                  style={{
                                    fontFamily: "DMSans_700Bold",
                                    fontSize: 12,
                                    color: "#140F28",
                                    marginRight: 7,
                                  }}
                                >
                                  {ctaText}
                                </Text>
                                <View
                                  style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 11,
                                    backgroundColor: "#7C5CFF",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  <Ionicons name="arrow-forward" size={12} color="#FFFFFF" />
                                </View>
                              </View>

                              {banner.promoCode ? (
                                <View
                                  style={{
                                    borderWidth: 1,
                                    borderStyle: "dashed",
                                    borderColor: "rgba(245, 196, 81, 0.58)",
                                    backgroundColor: "rgba(245, 196, 81, 0.15)",
                                    paddingHorizontal: 10,
                                    paddingVertical: 6.5,
                                    borderRadius: 999,
                                    flexDirection: "row",
                                    alignItems: "center",
                                  }}
                                >
                                  <Ionicons name="pricetag-outline" size={11} color="#F5C451" style={{ marginRight: 4 }} />
                                  <Text
                                    style={{
                                      fontFamily: "DMSans_700Bold",
                                      fontSize: 10.5,
                                      letterSpacing: 0.6,
                                      color: "#F5C451",
                                    }}
                                  >
                                    {banner.promoCode}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </ScrollView>
                {displayBanners.length > 1 && (
                  <View style={styles.bannerDots}>
                    {displayBanners.map((_, i) => (
                      <BannerDot
                        key={i}
                        active={i === activeBannerIndex}
                        activeColor={isDark ? "#F5C451" : palette.primary}
                        inactiveColor={isDark ? "rgba(198, 182, 255, 0.24)" : "rgba(94, 53, 177, 0.18)"}
                      />
                    ))}
                  </View>
                )}
              </View>
            ) : null}

            {/* CATEGORIES */}
            <View style={styles.categoriesContainer}>
              {[
                { id: "haircut", label: "Haircut", icon: "cut-outline" },
                { id: "facial", label: "Facial", icon: "happy-outline" },
                { id: "makeup", label: "Makeup", icon: "color-wand-outline" },
                { id: "massage", label: "Massage", icon: "leaf-outline" },
                { id: "nails", label: "Nails", icon: "hand-left-outline" },
              ].map((cat, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.categoryItem}
                  onPress={() => {
                    triggerHaptic("light");
                    navigate && navigate("CategoryDetail", { category: cat.label });
                  }}
                >
                  <View style={styles.categoryIconCircle}>
                    <DistrictCategoryIcon
                      id={cat.id}
                      primary={isDark ? "#E6E0FF" : palette.primary}
                      accent={theme.gold || (isDark ? "#F5C451" : "#E09F1F")}
                      size={28}
                    />
                  </View>
                  <Text style={styles.categoryLabel}>{cat.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {loading ? (
          <View style={styles.emptyBlock}>
            <ActivityIndicator size="small" color={palette.primary} />
            <Text style={styles.emptyText}>Loading salons in {selectedCity}…</Text>
          </View>
        ) : loadError && salons.length === 0 ? (
          <View style={styles.emptyBlock}>
            <Ionicons name="cloud-offline-outline" size={32} color={palette.muted} />
            <Text style={styles.emptyTitle}>Couldn't load salons</Text>
            <Text style={styles.emptyText}>Check your internet connection and try again.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => loadData(false)} activeOpacity={0.85}>
              <Ionicons name="refresh" size={15} color={C.textLight} style={{ marginRight: 6 }} />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : salons.length === 0 ? (
          <ComingSoonLocation
            city={selectedCity}
            onChangeLocation={handleLocationClick}
            onSelectQuickCity={handleCitySelect}
          />
        ) : (
          <>
            {/* Section: Top Rated Salons */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <Text style={styles.sectionTitle}>Top Rated Salons Near You</Text>
              </View>
              <TouchableOpacity style={styles.seeAllBtn} onPress={() => navigate && navigate("AllSalons", { city: selectedCity })}>
                <Text style={styles.seeAllText}>See All</Text>
                <Ionicons name="arrow-forward" size={14} color={palette.primary} style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            </View>

            {topRatedSalons.length > 0 ? (
              <SalonVerticalList salons={topRatedSalons} onSalonPress={handleSalonPress} styles={styles} />
            ) : null}

            {/* THANK YOU LETTER — open editorial footer */}
            <View style={styles.noteCard}>
              <View style={styles.noteOrnament} />
              <Text style={styles.noteEyebrow}>
                A NOTE FROM US
              </Text>
              <Text style={styles.noteQuote}>
                "Thank you for letting us be a part of your beauty journey. We promise to bring you the best experts, the finest salons, and an experience you'll love."
              </Text>
              <Text style={styles.noteSignature}>
                — The HairX Team
              </Text>
            </View>

            {/* Section: All Studios */}
            {/* <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBlock}>
                <Text style={styles.sectionTitle}>Every salon in {selectedCity}</Text>
              </View>
            </View>

            <SalonVerticalList salons={paginatedSalons} onSalonPress={handleSalonPress} styles={styles} /> */}

          </>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      <PermissionPromptModal
        visible={!!permissionModalType}
        type={permissionModalType || "location"}
        onEnable={handleEnablePermission}
        onSkip={handleSkipPermission}
        loading={permissionLoading}
      />
      <LocationPickerModal visible={locationModalVisible} selectedCity={selectedCity} onSelectCity={handleCitySelect} onClose={handleLocationClose} />
      <InteractiveMapModal visible={mapModalVisible} onClose={() => setMapModalVisible(false)} salons={salons} onSelectSalon={handleSalonPress} />
    </View>
  );
}

export default memo(HomeScreen);

// Category tile tints — pastel on light, translucent on dark so icons stay readable
const CATEGORY_TINTS = {
  haircut: [C.infoBg, "rgba(230, 57, 115, 0.16)"],
  facial: [C.warningBg, "rgba(245, 158, 11, 0.16)"],
  makeup: [C.infoBg, "rgba(139, 92, 246, 0.18)"],
  massage: [C.successBg, "rgba(16, 185, 129, 0.16)"],
  nails: [C.crimsonTint, "rgba(236, 72, 153, 0.16)"],
};

function getPalette(theme = {}, isDark = false) {
  return {
    canvas: theme.canvas || (C.bg),
    header: isDark ? C.bg : C.bg,
    surface: theme.surface || (C.surface),
    ink: theme.ink || (C.ink),
    body: isDark ? C.textSecondary : C.textSecondary,
    muted: C.muted,
    hairline: C.border,
    primary: theme.primary || (C.main),
  };
}

function buildStyles(theme, isDark) {
  const p = getPalette(theme, isDark);

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: p.canvas,
    },
    topAura: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 440,
    },
    scroller: {
      flex: 1,
    },
    content: {
      paddingBottom: 88,
    },

    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    sectionTitleBlock: {
      flex: 1,
    },
    sectionTitle: {
      fontFamily: "DMSans_700Bold",
      fontSize: 18,
      color: p.ink,
      letterSpacing: -0.3,
    },
    seeAllBtn: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 5,
      paddingHorizontal: 11,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(124, 92, 255, 0.16)" : "rgba(94, 53, 177, 0.08)",
    },
    seeAllText: {
      fontFamily: "DMSans_600SemiBold",
      fontSize: 12,
      color: p.primary,
    },

    // Header
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingTop: Platform.OS === "ios" ? 54 : 44,
      paddingBottom: 10,
      backgroundColor: "transparent",
    },
    headerLocation: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerCityText: {
      fontSize: 17,
      fontFamily: "DMSans_700Bold",
      color: p.ink,
      letterSpacing: -0.2,
    },
    headerSubtitleText: {
      fontSize: 11,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
      marginTop: 1,
    },
    headerBellBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: isDark ? "rgba(255,255,255,0.06)" : p.surface,
      borderWidth: 1,
      borderColor: isDark ? "rgba(255,255,255,0.08)" : p.hairline,
      alignItems: "center",
      justifyContent: "center",
    },
    headerBellBadge: {
      position: "absolute",
      top: 10,
      right: 12,
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: C.error,
      borderWidth: 1.5,
      borderColor: p.canvas,
    },

    // Search bar
    searchBar: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 16,
      marginBottom: 16,
      paddingHorizontal: 16,
      height: 46,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(22, 20, 36, 0.84)" : "rgba(255,255,255,0.92)",
      borderWidth: 1,
      borderColor: isDark ? "rgba(167, 139, 250, 0.22)" : "rgba(94, 53, 177, 0.12)",
      gap: 10,
      shadowColor: isDark ? "#000000" : "#5E35B1",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.34 : 0.07,
      shadowRadius: 16,
      elevation: 5,
    },
    searchPlaceholder: {
      fontSize: 13.5,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
    },

    // Banner dots
    bannerDots: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      marginTop: 10,
      gap: 6,
    },
    // Hero banner — ImageBackground handles cross-platform image + content stacking
    heroBannerContainer: {
      marginHorizontal: 16,
      borderRadius: 20,
      overflow: "hidden",
      height: 200,
      backgroundColor: isDark ? p.surface : C.border,
      marginBottom: 0,
    },
    heroBannerImageWrap: {
      width: "100%",
      height: "100%",
      position: "relative",
    },
    // Overlay sits absolutely over the full-bleed Image
    heroBannerOverlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 2,
      backgroundColor: isDark ? "rgba(0, 0, 0, 0.55)" : "rgba(0, 0, 0, 0.35)",
      justifyContent: "space-between",
      padding: 16,
      paddingVertical: 14,
    },
    heroBannerContent: {
      flex: 1,
      justifyContent: "center",
    },
    heroEyebrow: {
      fontSize: 10,
      fontFamily: "Oswald_700Bold",
      color: "rgba(255, 255, 255, 0.85)",
      letterSpacing: 1.5,
      marginBottom: 0,
      textShadowColor: "rgba(0,0,0,0.6)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    promoCodeBadge: {
      backgroundColor: p.primary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      flexDirection: "row",
      alignItems: "center",
      marginLeft: 8,
    },
    promoCodeBadgeText: {
      color: C.textLight,
      fontSize: 10,
      fontFamily: "Oswald_700Bold",
      letterSpacing: 0.5,
    },
    heroTitle: {
      fontSize: 22,
      fontFamily: "Oswald_700Bold",
      color: C.textLight,
      lineHeight: 28,
      marginBottom: 6,
      textShadowColor: "rgba(0,0,0,0.4)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    heroSubtitle: {
      fontSize: 12,
      color: "rgba(255, 255, 255, 0.88)",
      lineHeight: 17,
      marginBottom: 12,
      textShadowColor: "rgba(0,0,0,0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    heroBookBtn: {
      backgroundColor: p.primary,
      paddingHorizontal: 18,
      paddingVertical: 9,
      borderRadius: 20,
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
    },
    heroBookBtnText: {
      color: C.textLight,
      fontSize: 14,
      fontFamily: "Oswald_600SemiBold",
    },


    // Categories
    categoriesContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      paddingHorizontal: 16,
      marginBottom: 22,
    },
    categoryItem: {
      flex: 1,
      alignItems: "center",
    },
    categoryIconCircle: {
      width: 56,
      height: 56,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 7,
      backgroundColor: isDark ? "rgba(22, 20, 36, 0.88)" : "rgba(255,255,255,0.96)",
      borderWidth: 1,
      borderColor: isDark ? "rgba(167, 139, 250, 0.20)" : "rgba(94, 53, 177, 0.10)",
      shadowColor: isDark ? "#000000" : "#5E35B1",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.32 : 0.07,
      shadowRadius: 14,
      elevation: 4,
    },
    categoryLabel: {
      fontSize: 11.5,
      color: p.body,
      fontFamily: "DMSans_600SemiBold",
      textAlign: "center",
      letterSpacing: 0.1,
    },

    // "A note from us" open editorial footer
    noteCard: {
      marginHorizontal: 20,
      marginTop: 8,
      paddingVertical: 20,
      paddingHorizontal: 16,
      alignItems: "center",
      justifyContent: "center",
    },
    noteOrnament: {
      width: 32,
      height: 2,
      borderRadius: 1,
      backgroundColor: p.primary,
      opacity: 0.45,
      marginBottom: 12,
    },
    noteEyebrow: {
      fontSize: 10.5,
      fontFamily: "DMSans_700Bold",
      color: p.primary,
      letterSpacing: 1.6,
      marginBottom: 10,
      textAlign: "center",
      textTransform: "uppercase",
    },
    noteQuote: {
      fontSize: 14,
      fontFamily: "DMSans_400Regular",
      fontStyle: "italic",
      color: isDark ? "rgba(255,255,255,0.68)" : "rgba(21,18,38,0.62)",
      lineHeight: 22,
      textAlign: "center",
      marginBottom: 10,
    },
    noteSignature: {
      fontSize: 12,
      fontFamily: "DMSans_600SemiBold",
      color: p.muted,
      textAlign: "center",
      letterSpacing: 0.3,
    },

    horizontalCarousel: {
      marginBottom: S.sm,
    },
    verticalList: {
      paddingHorizontal: S.md,
    },

    // Empty / loading / error states
    emptyBlock: {
      paddingVertical: S.xxl,
      alignItems: "center",
      marginHorizontal: S.md,
      backgroundColor: p.surface,
      borderRadius: R.lg,
      borderWidth: 1,
      borderColor: p.hairline,
      padding: S.lg,
      gap: S.xs,
    },
    emptyTitle: {
      fontSize: FS.body,
      fontFamily: "Oswald_700Bold",
      color: p.ink,
      textAlign: "center",
    },
    emptyText: {
      fontSize: FS.bodySm,
      color: p.muted,
      textAlign: "center",
    },
    retryBtn: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 14,
      paddingHorizontal: 20,
      height: 42,
      borderRadius: 12,
      backgroundColor: p.primary,
    },
    retryBtnText: {
      color: C.textLight,
      fontSize: 14,
      fontFamily: "Oswald_700Bold",
    },
  });
}
