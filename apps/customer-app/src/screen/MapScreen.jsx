// src/screen/MapScreen.jsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
  StatusBar,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import { PLATFORM_RADIUS, PLATFORM_SHADOWS, isIOS } from "../theme/platform";
import { useLocationStore } from "../store/useLocationStore";
import { browseService } from "../services/browseService";
import { calculateDistance, cleanCityName } from "../services/locationService";
import FilterModal from "../components/FilterModal";
import LocationPickerModal from "../components/LocationPickerModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import mapService from "../services/mapService";
import ComingSoonLocation from "../components/ComingSoonLocation";
import { FF } from "../theme";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = SCREEN_WIDTH * 0.78;

const LIVE_CITIES = ["brahmapur", "bhubaneswar"];

// ids are the service.category values the API filters on
const CATEGORIES = [
  { id: "all", label: "All", icon: "sparkles-outline" },
  { id: "combo", label: "Combos", icon: "gift-outline" },
  { id: "hair", label: "Haircut", icon: "cut-outline" },
  { id: "skin", label: "Facials", icon: "water-outline" },
  { id: "nails", label: "Nails", icon: "color-wand-outline" },
  { id: "spa", label: "Spa", icon: "leaf-outline" },
];

// FilterModal "service type" ids -> API categories
const SERVICE_TYPE_TO_CATEGORY = { hair: "hair", facial: "skin", makeup: "makeup" };

// Map centre per city when we don't have the user's own position there
const CITY_COORDINATES = {
  brahmapur: { lat: 19.3150, lng: 84.7941 },
  berhampur: { lat: 19.3150, lng: 84.7941 },
  bhubaneswar: { lat: 20.2961, lng: 85.8245 },
  cuttack: { lat: 20.4625, lng: 85.8828 },
  puri: { lat: 19.8135, lng: 85.8312 },
  janla: { lat: 20.2400, lng: 85.7700 },
};
const DEFAULT_CENTER = CITY_COORDINATES.brahmapur;

// First branch that has real stored coordinates (Branch.address.coordinates = { lat, lng })
function getSalonCoords(salon) {
  for (const b of salon.branches || []) {
    const c = b?.address?.coordinates;
    if (Number.isFinite(c?.lat) && Number.isFinite(c?.lng)) return { lat: c.lat, lng: c.lng };
  }
  return null;
}

function getReviewCount(s) {
  return s.totalReviews ?? s.reviewsCount ?? s.rating?.totalReviews ?? 0;
}

// Salons without reviews only carry a placeholder score
function getRealRating(s) {
  if (getReviewCount(s) === 0) return null;
  const raw = typeof s.rating === "number" ? s.rating : s.rating?.avgScore;
  return Number.isFinite(raw) ? raw : null;
}

function getStartingPrice(s) {
  const p = s.startingPrice ?? s.minServicePrice;
  return typeof p === "number" && p > 0 ? p : null;
}

export default function MapScreen({ navigate, isActive = false }) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(theme, isDark, insets), [theme, isDark, insets]);
  const bottomBarInset = Math.max(insets.bottom, 10) + 68;
  const iconColor = theme.ink;
  const primaryColor = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const goldColor = theme?.gold || (isDark ? "#F5C451" : "#E09F1F");

  const selectedCity = useLocationStore((state) => state.selectedCity);
  const locationDetails = useLocationStore((state) => state.locationDetails);
  const setSelectedCity = useLocationStore((state) => state.setSelectedCity);
  const detectCurrentLocation = useLocationStore((state) => state.detectCurrentLocation);

  const [salons, setSalons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState(null);
  const [filters, setFilters] = useState({
    minRating: "all",
    priceRange: "all",
    sortBy: "recommended",
    serviceType: "all",
  });

  const webViewRef = useRef(null);
  const locatingRef = useRef(false);
  const lastFixAtRef = useRef(0);

  const cleanCity = cleanCityName(selectedCity || "");
  const cityKey = cleanCity.toLowerCase();
  const isCityLive = LIVE_CITIES.includes(cityKey);

  const gpsLat = Number.isFinite(locationDetails?.latitude) ? locationDetails.latitude : null;
  const gpsLng = Number.isFinite(locationDetails?.longitude) ? locationDetails.longitude : null;

  // The user's real position is only meaningful when it's in the city being browsed
  const hasGpsInCity =
    Boolean(locationDetails?.city) &&
    cleanCityName(locationDetails.city).toLowerCase() === cityKey &&
    gpsLat !== null &&
    gpsLng !== null;
  const cityCenter = CITY_COORDINATES[cityKey] || DEFAULT_CENTER;
  const centerLat = hasGpsInCity ? gpsLat : cityCenter.lat;
  const centerLng = hasGpsInCity ? gpsLng : cityCenter.lng;

  const locationAddressText = hasGpsInCity
    ? locationDetails?.formattedAddress || locationDetails?.area || selectedCity || ""
    : selectedCity || "";
  const commaIdx = locationAddressText.indexOf(",");
  const locationTitle = commaIdx >= 0 ? locationAddressText.slice(0, commaIdx) : locationAddressText;
  const locationSubtitle = commaIdx >= 0 ? locationAddressText.slice(commaIdx + 1).trim() : "Tap to change city";

  // A category pill wins; otherwise fall back to the service type picked in the filter sheet
  const effectiveCategory =
    selectedCategory !== "all" ? selectedCategory : SERVICE_TYPE_TO_CATEGORY[filters.serviceType] || null;

  useEffect(() => {
    let isMounted = true;
    if (!isCityLive) {
      setSalons([]);
      setLoading(false);
      return;
    }
    async function loadSalons() {
      setLoading(true);
      setLoadError(null);
      try {
        const params = { city: cleanCity, limit: 100, bypassCache: true };
        if (Number.isFinite(gpsLat) && Number.isFinite(gpsLng)) {
          params.lat = gpsLat;
          params.lng = gpsLng;
        }
        if (effectiveCategory) params.category = effectiveCategory;
        const res = await browseService.getSalons(params);
        let list = [];
        if (Array.isArray(res?.data?.data?.salons)) list = res.data.data.salons;
        else if (Array.isArray(res?.data?.salons)) list = res.data.salons;
        else if (Array.isArray(res?.data)) list = res.data;
        if (isMounted) setSalons(list);
      } catch (err) {
        console.warn("MapScreen fetch error:", err?.message);
        if (isMounted) {
          setSalons([]);
          setLoadError(err?.message || "Unable to load salons");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadSalons();
    return () => { isMounted = false; };
  }, [cleanCity, isCityLive, effectiveCategory, reloadKey, gpsLat, gpsLng]);

  const activeFilterCount = useMemo(() => {
    return [
      filters.minRating !== "all",
      filters.priceRange !== "all",
      filters.sortBy !== "recommended",
      filters.serviceType !== "all",
    ].filter(Boolean).length;
  }, [filters]);

  // Apply client-side filters, then map to what the Leaflet page renders
  const { pinned, unpinnedCount, matchCount } = useMemo(() => {
    let list = [...salons];

    if (filters.minRating !== "all") {
      const minVal = parseFloat(filters.minRating);
      list = list.filter((s) => {
        const r = getRealRating(s);
        return r !== null && r >= minVal;
      });
    }
    if (filters.priceRange !== "all") {
      list = list.filter((s) => {
        const price = getStartingPrice(s);
        if (price === null) return false;
        if (filters.priceRange === "budget") return price < 500;
        if (filters.priceRange === "moderate") return price >= 500 && price <= 1500;
        if (filters.priceRange === "luxury") return price > 1500;
        return true;
      });
    }

    const mapped = list.map((s) => {
      const coords = getSalonCoords(s);
      const rating = getRealRating(s);
      const reviews = getReviewCount(s);
      const distance =
        coords && hasGpsInCity ? calculateDistance(centerLat, centerLng, coords.lat, coords.lng) : null;
      return {
        id: String(s._id || s.id),
        name: s.name,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        image: s.coverImage || s.logo || null,
        ratingText: rating !== null ? `${rating.toFixed(1)} (${reviews})` : "New",
        distanceText: Number.isFinite(distance) ? `${distance.toFixed(1)} km` : "",
      };
    });

    const withCoords = mapped.filter((s) => s.latitude !== null);
    return { pinned: withCoords, unpinnedCount: mapped.length - withCoords.length, matchCount: mapped.length };
  }, [salons, filters, hasGpsInCity, centerLat, centerLng]);

  const mapHtml = useMemo(() => {
    return mapService.generateMapHtml({
      salons: pinned,
      centerLat,
      centerLng,
      selectedSalonId: null,
      isDark,
      userLat: gpsLat,
      userLng: gpsLng,
    });
  }, [pinned, isDark, centerLat, centerLng, gpsLat, gpsLng]);

  const openSalon = useCallback((id) => {
    const salon = salons.find((s) => String(s._id || s.id) === String(id));
    if (salon && navigate) navigate("SalonDetail", { salon });
  }, [salons, navigate]);

  const handleMapMessage = useCallback((event) => {
    const data = mapService.parseMapMessage(event);
    if (data?.type === "NAVIGATE_SALON" && data?.id) openSalon(data.id);
  }, [openSalon]);

  // Web: one listener for the iframe's messages, always calling the latest handler
  const handleMapMessageRef = useRef(handleMapMessage);
  handleMapMessageRef.current = handleMapMessage;
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const listener = (e) => {
      const iframe = typeof document !== "undefined" ? document.getElementById("leaflet-map-iframe") : null;
      if (!iframe?.contentWindow || e.source !== iframe.contentWindow) return;
      handleMapMessageRef.current(e);
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  const locateUser = useCallback(async ({ auto = false } = {}) => {
    if (locatingRef.current) return;
    locatingRef.current = true;
    setLocating(true);
    setLocationNotice(null);

    try {
      const geo = await detectCurrentLocation();
      const lat = geo?.latitude;
      const lng = geo?.longitude;

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error("Current location unavailable");
      }

      lastFixAtRef.current = Date.now();

      if (geo.isApproximate) {
        setLocationNotice("Showing an approximate location. Enable GPS for your exact position.");
      }

      const recenter = () =>
        mapService.recenterMap({
          webViewRef,
          iframeId: "leaflet-map-iframe",
          lat,
          lng,
        });

      // The map HTML re-renders with the new centre; nudge the live map too.
      recenter();
      setTimeout(recenter, 450);
    } catch (err) {
      setLocationNotice(
        auto
          ? "Location access is off. Tap the target to try again."
          : "Couldn't get your exact location. Check location permission and try again."
      );
    } finally {
      locatingRef.current = false;
      setLocating(false);
    }
  }, [detectCurrentLocation]);

  // Detect and centre on the real position whenever the Map tab becomes active.
  useEffect(() => {
    if (!isActive) return;

    if (Date.now() - lastFixAtRef.current < 30_000) {
      const fresh = useLocationStore.getState().locationDetails;
      if (Number.isFinite(fresh?.latitude) && Number.isFinite(fresh?.longitude)) {
        mapService.recenterMap({
          webViewRef,
          iframeId: "leaflet-map-iframe",
          lat: fresh.latitude,
          lng: fresh.longitude,
        });
      }
      return;
    }

    locateUser({ auto: true });
  }, [isActive, locateUser]);

  const handleApplyFilters = useCallback((next) => {
    setFilters(next);
    // Keep the pills in sync with the service type chosen in the sheet
    const mapped = SERVICE_TYPE_TO_CATEGORY[next.serviceType];
    if (mapped) setSelectedCategory(mapped);
    else if (next.serviceType === "all" && SERVICE_TYPE_TO_CATEGORY[filters.serviceType] === selectedCategory) {
      setSelectedCategory("all");
    }
  }, [filters.serviceType, selectedCategory]);

  const renderNotice = () => {
    if (loading || loadError || !isCityLive) return null;
    let title = null;
    let sub = null;
    if (matchCount === 0) {
      title = "No salons match";
      sub = "Try a different category or filter.";
    } else if (unpinnedCount > 0) {
      title =
        unpinnedCount === matchCount
          ? `Salons in ${selectedCity} aren't on the map yet`
          : `${unpinnedCount} ${unpinnedCount === 1 ? "salon isn't" : "salons aren't"} on the map yet`;
      sub = "They haven't added their map location.";
    }
    if (!title) return null;
    return (
      <View style={[styles.emptyCard, styles.noticeCard, { bottom: bottomBarInset + 16 }]}>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySub}>{sub}</Text>
        {matchCount > 0 ? (
          <TouchableOpacity
            style={styles.noticeBtn}
            activeOpacity={0.85}
            onPress={() => navigate && navigate("AllSalons", { city: selectedCity })}
          >
            <Text style={styles.noticeBtnText}>View all as a list</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const topInset = Math.max(insets?.top || 0, Platform.OS === "android" ? StatusBar.currentHeight || 24 : 16) + 8;

  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor="transparent" translucent />

      {/* Top Scrim for legibility over map */}
      <LinearGradient
        colors={
          isDark
            ? ["rgba(12,11,19,0.85)", "rgba(12,11,19,0.45)", "rgba(12,11,19,0)"]
            : ["rgba(248,247,251,0.92)", "rgba(248,247,251,0.55)", "rgba(248,247,251,0)"]
        }
        locations={[0, 0.55, 1]}
        style={[styles.topScrim, { height: topInset + (isCityLive ? 165 : 70) }]}
        pointerEvents="none"
      />

      {/* HEADER OVERLAY */}
      <View style={[styles.headerOverlay, { paddingTop: topInset }]} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => {
              triggerHaptic("selection");
              setLocationModalVisible(true);
            }}
            style={styles.locationPill}
          >
            <View style={[styles.locationPinDot, { backgroundColor: primaryColor + "1A" }]}>
              <Ionicons name="location" size={15} color={primaryColor} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={styles.locationCityText} numberOfLines={1}>{locationTitle || "Choose city"}</Text>
                <Ionicons name="chevron-down" size={12} color={iconColor} style={{ marginLeft: 4 }} />
              </View>
              <Text style={styles.locationAreaText} numberOfLines={1}>{locationSubtitle}</Text>
            </View>
          </TouchableOpacity>

          {isCityLive && (
            <View style={styles.topRightBtns}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.iconCircleBtn}
                onPress={() => {
                  triggerHaptic("selection");
                  navigate && navigate("AllSalons", { city: selectedCity });
                }}
              >
                <Ionicons name="list-outline" size={19} color={iconColor} />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.iconCircleBtn}
                onPress={() => {
                  triggerHaptic("selection");
                  navigate && navigate("NotificationCenter");
                }}
              >
                <Ionicons name="notifications-outline" size={19} color={iconColor} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {isCityLive && (
          <>
            {/* Search Pill */}
            <View style={styles.searchPill}>
              <Ionicons name="search-outline" size={17} color={theme.muted} style={{ marginRight: 8 }} />
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => navigate && navigate("Explore")}
                style={{ flex: 1, paddingVertical: 12 }}
              >
                <Text style={styles.searchPlaceholder}>Search salons, services…</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  triggerHaptic("selection");
                  setFilterModalVisible(true);
                }}
                style={[
                  styles.filterIconButton,
                  activeFilterCount > 0 && { backgroundColor: primaryColor + "1F" },
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={17}
                  color={activeFilterCount > 0 ? primaryColor : iconColor}
                />
                {activeFilterCount > 0 && (
                  <View style={[styles.filterBadge, { backgroundColor: primaryColor }]}>
                    <Text style={[styles.filterBadgeText, { color: onPrimary }]}>{activeFilterCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Categories */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 10, flexGrow: 0 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}
            >
              {CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => {
                      triggerHaptic("selection");
                      setSelectedCategory(cat.id);
                    }}
                    activeOpacity={0.85}
                    style={[styles.catPill, isSelected ? styles.catPillActive : styles.catPillInactive]}
                  >
                    <Ionicons
                      name={cat.icon}
                      size={13}
                      color={isSelected ? onPrimary : primaryColor}
                      style={{ marginRight: 5 }}
                    />
                    <Text style={[styles.catText, isSelected ? styles.catTextActive : styles.catTextInactive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>

      {/* MAIN CONTENT AREA */}
      {!isCityLive ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingTop: Math.max(insets?.top || 20, 20) + 70,
            paddingBottom: bottomBarInset + 20,
          }}
          showsVerticalScrollIndicator={false}
        >
          <ComingSoonLocation
            city={selectedCity}
            onChangeLocation={() => setLocationModalVisible(true)}
            onSelectQuickCity={(city) => setSelectedCity(city)}
          />
        </ScrollView>
      ) : loadError ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 }}>
          <View style={styles.emptyCard}>
            <Ionicons name="cloud-offline-outline" size={28} color={theme.muted} />
            <Text style={[styles.emptyTitle, { marginTop: 8 }]}>Couldn't load salons</Text>
            <Text style={[styles.emptySub, { textAlign: "center" }]}>Check your internet connection and try again.</Text>
            <TouchableOpacity style={styles.noticeBtn} activeOpacity={0.85} onPress={() => setReloadKey((k) => k + 1)}>
              <Text style={styles.noticeBtnText}>Try again</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* INTERACTIVE MAP ENGINE */
        <View style={styles.mapContainer}>
          {Platform.OS === "web" ? (
            <iframe
              id="leaflet-map-iframe"
              title="Salon Interactive Map"
              srcDoc={mapHtml}
              sandbox="allow-scripts"
              style={{ width: "100%", height: "100%", border: "none" }}
            />
          ) : (
            <WebView
              key={isDark ? "map-dark" : "map-light"}
              ref={webViewRef}
              originWhitelist={["https://localhost", "about:blank"]}
              source={{ html: mapHtml, baseUrl: "https://localhost" }}
              style={{ flex: 1, width: "100%", height: "100%", backgroundColor: theme.canvas }}
              onMessage={handleMapMessage}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              scalesPageToFit={false}
              mixedContentMode="never"
              cacheEnabled={false}
            />
          )}

          {loading ? (
            <View style={[styles.emptyCard, styles.noticeCard, { bottom: bottomBarInset + 16, flexDirection: "row" }]}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.emptySub, { marginTop: 0, marginLeft: 8 }]}>Loading salons in {selectedCity}…</Text>
            </View>
          ) : null}

          {renderNotice()}

          {/* Nearby Pinned Salons Preview Strip */}
          {!loading && pinned.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.previewStrip, { bottom: bottomBarInset + 12 }]}
              contentContainerStyle={styles.previewStripContent}
            >
              {pinned.slice(0, 12).map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.previewCard}
                  activeOpacity={0.9}
                  onPress={() => {
                    triggerHaptic("selection");
                    openSalon(item.id);
                  }}
                >
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={styles.previewThumb} contentFit="cover" />
                  ) : (
                    <View style={[styles.previewThumb, styles.previewThumbFallback]}>
                      <Ionicons name="sparkles" size={18} color={primaryColor} />
                    </View>
                  )}
                  <View style={styles.previewInfo}>
                    <Text style={styles.previewName} numberOfLines={1}>{item.name}</Text>
                    <View style={styles.previewMetaRow}>
                      <Ionicons name="star" size={11} color={goldColor} />
                      <Text style={styles.previewMetaText} numberOfLines={1}>
                        {item.ratingText}{item.distanceText ? ` · ${item.distanceText}` : ""}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={theme.muted} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}

          {/* Floating Map Controls */}
          {locationNotice ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => locateUser()}
              style={[
                styles.locationNotice,
                { bottom: bottomBarInset + (pinned.length > 0 && !loading ? 156 : 72) },
              ]}
            >
              <Ionicons name="location-outline" size={15} color={theme.primary} />
              <Text style={styles.locationNoticeText}>{locationNotice}</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              triggerHaptic("selection");
              locateUser();
            }}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel="Show my current location"
            style={[
              styles.mapControlButton,
              { bottom: bottomBarInset + (pinned.length > 0 && !loading ? 100 : 16) },
            ]}
          >
            {locating ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="locate" size={20} color={primaryColor} />
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* MODALS */}
      <FilterModal
        visible={filterModalVisible}
        filters={filters}
        onApplyFilters={handleApplyFilters}
        onClose={() => setFilterModalVisible(false)}
      />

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

function getStyles(p, isDark, insets) {
  const pillBg = isDark ? "rgba(21, 20, 33, 0.94)" : "rgba(255, 255, 255, 0.96)";
  const border = p.hairline || (isDark ? "rgba(255,255,255,0.09)" : "#EAE6F3");
  const primary = p.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = p.onPrimary || "#FFFFFF";
  const pillShadow = isIOS
    ? { shadowColor: "#000000", shadowOffset: { width: 0, height: 6 }, shadowOpacity: isDark ? 0.35 : 0.12, shadowRadius: 14 }
    : {};
  const pillElevation = isIOS ? {} : { elevation: 5 };

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: p.canvas,
    },
    topScrim: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 10,
    },
    headerOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 20,
    },
    topRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      marginBottom: 10,
    },
    locationPill: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 9999,
      ...pillShadow,
      ...pillElevation,
      maxWidth: "70%",
    },
    locationPinDot: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 8,
    },
    locationCityText: {
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
      color: p.ink,
    },
    locationAreaText: {
      fontSize: 11.5,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
      marginTop: 1,
    },
    topRightBtns: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    iconCircleBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      ...pillShadow,
      ...pillElevation,
    },
    searchPill: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 16,
      paddingHorizontal: 14,
      marginHorizontal: 16,
      height: 46,
      ...pillShadow,
      ...pillElevation,
    },
    searchPlaceholder: {
      fontSize: 14,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
    },
    filterIconButton: {
      width: 34,
      height: 34,
      marginLeft: 6,
      backgroundColor: p.surfaceStrong || (isDark ? "#1D1B2B" : "#F1EEF8"),
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    filterBadge: {
      position: "absolute",
      top: -4,
      right: -4,
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      paddingHorizontal: 4,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1.5,
      borderColor: pillBg,
    },
    filterBadgeText: {
      fontSize: 9,
      fontFamily: "DMSans_600SemiBold",
    },

    catPill: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 9999,
      borderWidth: 1,
      ...PLATFORM_SHADOWS.sm,
    },
    catPillActive: {
      backgroundColor: primary,
      borderColor: primary,
    },
    catPillInactive: {
      backgroundColor: pillBg,
      borderColor: border,
    },
    catText: {
      fontSize: 12.5,
      fontFamily: "DMSans_600SemiBold",
    },
    catTextActive: {
      color: onPrimary,
    },
    catTextInactive: {
      color: p.ink,
    },

    mapContainer: {
      flex: 1,
      position: "relative",
    },
    previewStrip: {
      position: "absolute",
      left: 0,
      right: 0,
      zIndex: 15,
    },
    previewStripContent: {
      paddingHorizontal: 16,
      gap: 10,
    },
    previewCard: {
      width: 244,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 18,
      padding: 10,
      ...pillShadow,
      ...pillElevation,
    },
    previewThumb: {
      width: 52,
      height: 52,
      borderRadius: 13,
      backgroundColor: p.surfaceStrong || "#1D1B2B",
      marginRight: 10,
    },
    previewThumbFallback: {
      alignItems: "center",
      justifyContent: "center",
    },
    previewInfo: {
      flex: 1,
      marginRight: 6,
    },
    previewName: {
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
      color: p.ink,
      marginBottom: 3,
    },
    previewMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    previewMetaText: {
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
    },
    mapControlButton: {
      position: "absolute",
      right: 16,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      ...pillShadow,
      ...pillElevation,
      ...(isIOS ? {} : { elevation: 6 }),
      zIndex: 15,
    },
    locationNotice: {
      position: "absolute",
      left: 16,
      right: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      borderRadius: PLATFORM_RADIUS.button,
      paddingHorizontal: 12,
      paddingVertical: 9,
      ...pillShadow,
      ...pillElevation,
      zIndex: 15,
    },
    locationNoticeText: {
      flex: 1,
      fontSize: 11.5,
      fontFamily: "DMSans_400Regular",
      color: p.body,
    },

    emptyCard: {
      alignSelf: "center",
      width: CARD_WIDTH,
      backgroundColor: pillBg,
      borderWidth: 1,
      borderColor: border,
      borderRadius: 20,
      padding: 16,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: {
      fontSize: 15,
      fontFamily: FF.display,
      color: p.ink,
    },
    emptySub: {
      fontSize: 12.5,
      fontFamily: "DMSans_400Regular",
      color: p.muted,
      marginTop: 3,
    },
    noticeCard: {
      position: "absolute",
      ...PLATFORM_SHADOWS.lg,
    },
    noticeBtn: {
      marginTop: 12,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: primary,
    },
    noticeBtnText: {
      color: onPrimary,
      fontSize: 13.5,
      fontFamily: "DMSans_600SemiBold",
    },
  });
}
