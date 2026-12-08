// src/screen/CategoryDetailScreen.jsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { C } from "../theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocationStore } from "../store/useLocationStore";
import { browseService } from "../services/browseService";
import { cleanCityName } from "../services/locationService";
import DistrictAmbientAura from "../components/DistrictAmbientAura";
import SalonCard from "../components/SalonCard";
import ComingSoonLocation from "../components/ComingSoonLocation";
import LocationPickerModal from "../components/LocationPickerModal";

const CATEGORY_CONFIGS = {
  haircut: {
    title: "Haircut",
    subtitle: "Stylish cuts for a better you",
    eyebrow: "HAIRCUT",
    heroTitle: "Fresh Look\nNew You",
    heroDesc: (city) => `Get stylish haircuts from expert professionals in ${city}`,
    badge: "Good Hair\nBetter Mood",
    heroImage: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80",
    tags: ["Men's Haircut", "Beard Styling", "Hair Spa", "Hair Color"],
  },
  facial: {
    title: "Facial",
    subtitle: "Glow & revitalize your skin",
    eyebrow: "FACIAL & CARE",
    heroTitle: "Radiant Skin\nPure Bliss",
    heroDesc: (city) => `Discover rejuvenating facial treatments in ${city}`,
    badge: "Glow From\nWithin",
    heroImage: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80",
    tags: ["Clean Up", "Fruit Facial", "Gold Facial", "Anti-Aging"],
  },
  makeup: {
    title: "Makeup",
    subtitle: "Glamour for every occasion",
    eyebrow: "MAKEUP ARTISTRY",
    heroTitle: "Flawless Beauty\nUnmatched Style",
    heroDesc: (city) => `Book professional makeup artists in ${city}`,
    badge: "Own Your\nGlam",
    heroImage: "https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=800&q=80",
    tags: ["Bridal Makeup", "Party Makeup", "HD Makeup", "Eye Styling"],
  },
  massage: {
    title: "Massage",
    subtitle: "Relaxation & therapeutic therapy",
    eyebrow: "BODY & MASSAGE",
    heroTitle: "Unwind & Reset\nYour Mind",
    heroDesc: (city) => `Premium body spa & massage therapy in ${city}`,
    badge: "Ultimate\nRelaxation",
    heroImage: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=800&q=80",
    tags: ["Swedish Massage", "Deep Tissue", "Head Massage", "Aroma Spa"],
  },
  nails: {
    title: "Nails",
    subtitle: "Artistic nail care & extensions",
    eyebrow: "NAIL ART & CARE",
    heroTitle: "Perfect Nails\nBold Statements",
    heroDesc: (city) => `Top nail art salons & manicure experts in ${city}`,
    badge: "Nail Magic\nEvery Day",
    heroImage: "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=800&q=80",
    tags: ["Nail Art", "Gel Polish", "Manicure", "Pedicure"],
  },
};

// Home screen category labels -> service.category enum values in the API
const API_CATEGORY = {
  haircut: "hair",
  facial: "skin",
  massage: "spa",
  makeup: "makeup",
  nails: "nails",
};

const LIVE_CITIES = ["brahmapur", "bhubaneswar"];
const PLACEHOLDER_COVER = "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80";

// Area is the last segment of the branch street: "Plot 12, KIIT Square, Patia" -> "Patia"
function getArea(salon) {
  const addr = (salon.address && typeof salon.address === "object" ? salon.address : null) || salon.branches?.[0]?.address;
  const parts = (addr?.street || "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] || addr?.city || null;
}

// Map an API salon to what the list renders, without inventing ratings, distances or tags
function normalizeSalon(s) {
  const ratingObj = s.rating && typeof s.rating === "object" ? s.rating : null;
  const reviewCount = s.totalReviews ?? s.reviewsCount ?? ratingObj?.totalReviews ?? 0;
  const score = typeof s.rating === "number" ? s.rating : ratingObj?.avgScore || 0;
  const tags = (s.categories || s.tags || []).filter((t) => typeof t === "string");
  return {
    _id: s._id || s.id,
    raw: s,
    name: s.name || "Salon",
    score,
    reviewCount,
    area: getArea(s),
    distance: s.distance ?? s.distanceKm ?? null,
    coverImage: s.coverImage || s.logo || PLACEHOLDER_COVER,
    tags,
    isVerified: s.isVerified === true,
    startingPrice: typeof s.startingPrice === "number" ? s.startingPrice : null,
  };
}

export default function CategoryDetailScreen({ goBack, navigate, routeParams = {} }) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const selectedCity = useLocationStore((state) => state.selectedCity) || "Brahmapur";
  const locationDetails = useLocationStore((state) => state.locationDetails);
  const setSelectedCity = useLocationStore((state) => state.setSelectedCity);
  const [locationModalVisible, setLocationModalVisible] = useState(false);

  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme?.gold || "#F5C451";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const mutedColor = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");

  const categoryName = routeParams?.category || routeParams?.search || "Haircut";
  const configKey = categoryName.toLowerCase();
  const config = CATEGORY_CONFIGS[configKey] || {
    title: categoryName,
    subtitle: `Stylish ${categoryName.toLowerCase()} services near you`,
    eyebrow: categoryName.toUpperCase(),
    heroTitle: `Fresh Look\nNew You`,
    heroDesc: (city) => `Get top-rated ${categoryName.toLowerCase()} services from professionals in ${city}`,
    badge: "Good Hair\nBetter Mood",
    heroImage: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80",
    tags: [categoryName, "Styling", "Treatment", "Grooming"],
  };

  const [activeSort, setActiveSort] = useState("Recommended"); // "Recommended" | "Rating" | "Price"
  const [ratingFilter, setRatingFilter] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [salons, setSalons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const isCityLive = LIVE_CITIES.includes(cleanCityName(selectedCity).toLowerCase());

  // The API already filters by category, so its results are used as-is
  useEffect(() => {
    let isMounted = true;
    async function loadSalons() {
      setLoading(true);
      setLoadError(null);
      try {
        const cleanCity = cleanCityName(selectedCity);
        // The API matches the service's stored category (hair, skin, spa, ...), not the display label
        const apiCategory = API_CATEGORY[categoryName.toLowerCase()] || categoryName.toLowerCase();
        const params = { city: cleanCity, category: apiCategory, limit: 100, bypassCache: true };
        if (Number.isFinite(locationDetails?.latitude) && Number.isFinite(locationDetails?.longitude)) {
          params.lat = locationDetails.latitude;
          params.lng = locationDetails.longitude;
        }
        const res = await browseService.getSalons(params);
        const fetched = res.data?.salons || (Array.isArray(res.data) ? res.data : []);
        if (isMounted) setSalons(fetched.map(normalizeSalon));
      } catch (err) {
        console.warn("Failed to fetch salons for category screen:", err);
        if (isMounted) {
          setSalons([]);
          setLoadError(err.message || "Unable to load salons");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadSalons();
    return () => { isMounted = false; };
  }, [selectedCity, categoryName, reloadKey, locationDetails?.latitude, locationDetails?.longitude]);

  const filteredSalons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = salons.filter((s) => {
      if (q) {
        const haystack = [s.name, s.area, ...s.tags].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      // Salons without reviews have no real rating, so they can't satisfy a rating filter
      if (ratingFilter && (s.reviewCount === 0 || s.score < ratingFilter)) return false;
      return true;
    });

    if (activeSort === "Rating") {
      list.sort((a, b) => (b.reviewCount > 0 ? b.score : 0) - (a.reviewCount > 0 ? a.score : 0) || b.reviewCount - a.reviewCount);
    } else if (activeSort === "Price") {
      list.sort((a, b) => (a.startingPrice ?? Infinity) - (b.startingPrice ?? Infinity));
    }
    return list;
  }, [salons, searchQuery, ratingFilter, activeSort]);

  const handleSalonPress = useCallback((salon) => {
    if (navigate) {
      navigate("SalonDetail", { salonId: salon._id, salon: salon.raw });
    }
  }, [navigate]);

  const toggleSort = (sort) => setActiveSort((prev) => (prev === sort ? "Recommended" : sort));

  const styles = React.useMemo(() => buildStyles(theme, isDark), [theme, isDark]);
  const baseGrad = isDark ? ["#201442", "#150F2B", "#0F0C1D"] : ["#392174", "#271654", "#1B0F3C"];
  const fadeSolid = isDark ? "#150F2B" : "#271654";
  const fadeMid = isDark ? "rgba(21, 15, 43, 0.84)" : "rgba(39, 22, 84, 0.84)";
  const fadeClear = isDark ? "rgba(21, 15, 43, 0)" : "rgba(39, 22, 84, 0)";

  return (
    <View style={styles.container}>
      <DistrictAmbientAura isDark={isDark} height={420} variant="category" />
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor="transparent" translucent />

      {/* Header Bar */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 4 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={goBack} activeOpacity={0.75}>
          <Ionicons name="arrow-back" size={20} color={inkColor} />
        </TouchableOpacity>

        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>{config.title}</Text>
          <Text style={styles.headerSubtitle}>{config.subtitle}</Text>
        </View>

        <TouchableOpacity
          style={styles.searchIconBtn}
          onPress={() => setIsSearching((prev) => !prev)}
          activeOpacity={0.75}
        >
          <Ionicons name={isSearching ? "close" : "search-outline"} size={19} color={inkColor} />
        </TouchableOpacity>
      </View>

      {/* Search Input Box (Collapsible) */}
      {isSearching && (
        <View style={styles.searchPillWrap}>
          <Ionicons name="search-outline" size={17} color={mutedColor} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder={`Search ${config.title.toLowerCase()} salons...`}
            placeholderTextColor={mutedColor}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color={mutedColor} />
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      {/* Scrollable Content Body */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* District Editorial Split-Fade Hero Banner */}
        <View style={styles.heroCard}>
          <LinearGradient colors={baseGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.heroRight}>
            <Image
              source={config.heroImage}
              style={styles.heroImage}
              contentFit="cover"
              placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }}
              transition={300}
              cachePolicy="memory-disk"
            />
            <LinearGradient
              colors={[fadeSolid, fadeMid, fadeClear]}
              locations={[0, 0.36, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
          <View style={styles.heroLeft}>
            <View style={styles.heroEyebrowPill}>
              <View style={[styles.heroEyebrowDot, { backgroundColor: gold }]} />
              <Text style={styles.heroEyebrow}>{config.eyebrow}</Text>
            </View>
            <Text style={styles.heroTitle}>{config.heroTitle}</Text>
            <Text style={styles.heroDesc}>{config.heroDesc(selectedCity)}</Text>
          </View>
        </View>

        {/* Sort & Filter Controls Row */}
        {isCityLive && !loadError ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {[
              { key: "Rating", label: "Top rated", icon: "trending-up", active: activeSort === "Rating", onPress: () => toggleSort("Rating") },
              { key: "Price", label: "Price: low to high", icon: "pricetag-outline", active: activeSort === "Price", onPress: () => toggleSort("Price") },
              { key: "Stars", label: "4.0+", icon: "star", active: ratingFilter === 4.0, onPress: () => setRatingFilter((prev) => (prev === 4.0 ? null : 4.0)) },
            ].map((pill) => (
              <TouchableOpacity
                key={pill.key}
                style={[styles.filterPill, pill.active && styles.filterPillActive]}
                onPress={pill.onPress}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={pill.icon}
                  size={14}
                  color={pill.active ? "#FFFFFF" : mutedColor}
                  style={{ marginRight: 5 }}
                />
                <Text style={[styles.filterPillText, pill.active && styles.filterPillTextActive]}>{pill.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        {/* Count Header & Map View Button */}
        {!loading && isCityLive && !loadError && salons.length > 0 && (
          <View style={styles.listHeaderRow}>
            <Text style={styles.salonsCountText}>
              {filteredSalons.length} {filteredSalons.length === 1 ? "salon" : "salons"} found
            </Text>

            <TouchableOpacity
              style={styles.mapViewBtn}
              onPress={() => navigate && navigate("Map")}
              activeOpacity={0.8}
            >
              <Ionicons name="map-outline" size={14} color={primary} style={{ marginRight: 5 }} />
              <Text style={styles.mapViewBtnText}>Map View</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Salons List */}
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color={primary} />
            <Text style={styles.loadingText}>Loading salons...</Text>
          </View>
        ) : !isCityLive ? (
          <ComingSoonLocation
            city={selectedCity}
            onChangeLocation={() => setLocationModalVisible(true)}
            onSelectQuickCity={(c) => setSelectedCity(c)}
          />
        ) : loadError ? (
          <View style={styles.emptyBox}>
            <Ionicons name="cloud-offline-outline" size={40} color={mutedColor} />
            <Text style={styles.emptyTitle}>Couldn't load salons</Text>
            <Text style={styles.emptySub}>Check your internet connection and try again.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => setReloadKey((k) => k + 1)} activeOpacity={0.85}>
              <Ionicons name="refresh" size={14} color="#FFFFFF" style={{ marginRight: 5 }} />
              <Text style={styles.retryBtnText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : salons.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="storefront-outline" size={40} color={mutedColor} />
            <Text style={styles.emptyTitle}>No {config.title.toLowerCase()} salons yet</Text>
            <Text style={styles.emptySub}>No salons in {selectedCity} offer this service right now.</Text>
          </View>
        ) : filteredSalons.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="search-outline" size={40} color={mutedColor} />
            <Text style={styles.emptyTitle}>No salons found</Text>
            <Text style={styles.emptySub}>Try adjusting your filters or search criteria</Text>
          </View>
        ) : (
          filteredSalons.map((salon, idx) => (
            <SalonCard
              key={salon._id}
              salon={salon.raw}
              index={idx}
              isHorizontal={false}
              onPress={() => handleSalonPress(salon)}
            />
          ))
        )}

        {/* Bottom Consultation CTA Banner */}
        <View style={styles.ctaBanner}>
          <View style={styles.ctaIconCircle}>
            <Ionicons name="headset-outline" size={20} color={primary} />
          </View>

          <View style={styles.ctaTextWrap}>
            <Text style={styles.ctaTitle}>Not sure what to choose?</Text>
            <Text style={styles.ctaSub}>Get free advice from our beauty experts.</Text>
          </View>

          <TouchableOpacity
            style={styles.chatNowBtn}
            onPress={() => navigate && navigate("Support")}
            activeOpacity={0.8}
          >
            <Text style={styles.chatNowText}>Chat Now</Text>
            <Ionicons name="arrow-forward" size={13} color={primary} style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <LocationPickerModal
        visible={locationModalVisible}
        selectedCity={selectedCity}
        onSelectCity={(city) => {
          setSelectedCity(city);
          setLocationModalVisible(false);
        }}
        onClose={() => setLocationModalVisible(false)}
      />
    </View>
  );
}

function buildStyles(theme = {}, isDark = false) {
  const bg = theme.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = isDark ? "#161424" : "#FFFFFF";
  const border = isDark ? "rgba(167, 139, 250, 0.20)" : "rgba(94, 53, 177, 0.11)";
  const ink = theme.ink || (isDark ? "#FFFFFF" : "#151226");
  const muted = theme.muted || (isDark ? "#9E98B8" : "#6D6782");
  const primary = theme.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const pillTint = isDark ? "rgba(124, 92, 255, 0.16)" : "rgba(94, 53, 177, 0.08)";

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingBottom: 12,
      backgroundColor: "transparent",
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.90)",
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    headerTextWrap: {
      flex: 1,
    },
    headerTitle: {
      fontFamily: "DMSans_700Bold",
      fontSize: 19,
      color: ink,
      letterSpacing: -0.3,
    },
    headerSubtitle: {
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      color: muted,
      marginTop: 1,
    },
    searchIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.90)",
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    searchPillWrap: {
      flexDirection: "row",
      alignItems: "center",
      marginHorizontal: 16,
      marginBottom: 12,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 999,
      paddingHorizontal: 16,
      height: 44,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      fontFamily: "DMSans_400Regular",
      color: ink,
      paddingVertical: 0,
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingBottom: 40,
    },
    /* District Editorial Hero Card */
    heroCard: {
      borderRadius: 24,
      overflow: "hidden",
      position: "relative",
      minHeight: 168,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: isDark ? "rgba(176, 150, 255, 0.30)" : "rgba(124, 92, 255, 0.24)",
      shadowColor: isDark ? "#7C5CFF" : "#4A2796",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.28 : 0.16,
      shadowRadius: 18,
      elevation: 8,
    },
    heroLeft: {
      width: "66%",
      padding: 18,
      zIndex: 3,
      justifyContent: "center",
    },
    heroEyebrowPill: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      backgroundColor: "rgba(124, 92, 255, 0.24)",
      borderWidth: 1,
      borderColor: "rgba(206, 190, 255, 0.30)",
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      marginBottom: 10,
    },
    heroEyebrowDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      marginRight: 6,
    },
    heroEyebrow: {
      fontSize: 10,
      fontFamily: "DMSans_700Bold",
      letterSpacing: 0.9,
      color: "#EFE9FF",
    },
    heroTitle: {
      fontSize: 21,
      fontFamily: "DMSans_700Bold",
      color: "#FFFFFF",
      lineHeight: 25,
      letterSpacing: -0.35,
      marginBottom: 6,
    },
    heroDesc: {
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      color: "rgba(228, 220, 255, 0.84)",
      lineHeight: 17,
    },
    heroRight: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      width: "54%",
      overflow: "hidden",
    },
    heroImage: {
      width: "100%",
      height: "100%",
    },
    /* Filter Row */
    filterRow: {
      flexDirection: "row",
      marginBottom: 16,
      paddingRight: 10,
    },
    filterPill: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      marginRight: 8,
    },
    filterPillActive: {
      borderColor: primary,
      backgroundColor: primary,
    },
    filterPillText: {
      fontSize: 12.5,
      fontFamily: "DMSans_600SemiBold",
      color: muted,
    },
    filterPillTextActive: {
      color: "#FFFFFF",
      fontFamily: "DMSans_700Bold",
    },
    /* List Header */
    listHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 14,
    },
    salonsCountText: {
      fontSize: 16,
      fontFamily: "DMSans_700Bold",
      color: ink,
      letterSpacing: -0.2,
    },
    mapViewBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: pillTint,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    mapViewBtnText: {
      fontSize: 12,
      fontFamily: "DMSans_600SemiBold",
      color: primary,
    },
    /* Consultation Banner */
    ctaBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: surface,
      borderRadius: 20,
      padding: 14,
      marginTop: 8,
      borderWidth: 1,
      borderColor: border,
    },
    ctaIconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: pillTint,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    ctaTextWrap: {
      flex: 1,
    },
    ctaTitle: {
      fontSize: 13.5,
      fontFamily: "DMSans_700Bold",
      color: ink,
    },
    ctaSub: {
      fontSize: 11.5,
      fontFamily: "DMSans_400Regular",
      color: muted,
      marginTop: 2,
    },
    chatNowBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: pillTint,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
    },
    chatNowText: {
      fontSize: 12,
      fontFamily: "DMSans_700Bold",
      color: primary,
    },
    loadingBox: {
      alignItems: "center",
      paddingVertical: 40,
    },
    loadingText: {
      fontSize: 13,
      fontFamily: "DMSans_500Medium",
      color: muted,
      marginTop: 8,
    },
    emptyBox: {
      alignItems: "center",
      paddingVertical: 40,
    },
    emptyTitle: {
      fontSize: 16,
      fontFamily: "DMSans_700Bold",
      color: ink,
      marginTop: 10,
    },
    emptySub: {
      fontSize: 12.5,
      fontFamily: "DMSans_400Regular",
      color: muted,
      marginTop: 4,
      textAlign: "center",
    },
    retryBtn: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 14,
      paddingHorizontal: 20,
      height: 42,
      borderRadius: 999,
      backgroundColor: primary,
    },
    retryBtnText: {
      color: "#FFFFFF",
      fontSize: 13.5,
      fontFamily: "DMSans_700Bold",
    },
  });
}
