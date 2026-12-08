import React, { memo, useCallback } from "react";
import { View, Text, StyleSheet, Dimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { C, FF, R } from "../theme";
import { useFavorites } from "../context/FavoritesContext";
import { useTheme } from "../context/ThemeContext";
import BouncyButton from "./BouncyButton";
import AppleTouchable from "./AppleTouchable";
import AnimatedHeart from "./AnimatedHeart";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const BLURHASH = "LKO2?U%2Tw=w]~RBVZRi};RPxuwH";

const DEMO_IMAGES = [
  "https://images.unsplash.com/photo-1560066984-138dadb4c035?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?q=80&w=800&auto=format&fit=crop",
];

function getArea(address) {
  const street = address?.street;
  if (typeof street !== "string") return null;
  const parts = street.split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : null;
}

function getLowestServicePrice(salon) {
  if (!salon) return null;
  const candidatePrices = [];

  [salon.minServicePrice, salon.startingPrice, salon.minPrice].forEach((p) => {
    if (typeof p === "number" && p > 0) {
      candidatePrices.push(p >= 1000 ? Math.round(p / 100) : Math.round(p));
    } else if (typeof p === "string" && p.trim()) {
      const parsed = parseFloat(p.replace(/[^0-9.]/g, ""));
      if (Number.isFinite(parsed) && parsed > 0) {
        candidatePrices.push(parsed >= 1000 ? Math.round(parsed / 100) : Math.round(parsed));
      }
    }
  });

  if (Array.isArray(salon.services)) {
    salon.services.forEach((s) => {
      if (typeof s?.price === "number" && s.price > 0) {
        candidatePrices.push(s.price >= 1000 ? Math.round(s.price / 100) : Math.round(s.price));
      }
    });
  }

  if (salon.serviceSummary?.priceRange?.min) {
    const parsed = parseFloat(String(salon.serviceSummary.priceRange.min).replace(/[^0-9.]/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) {
      candidatePrices.push(Math.round(parsed));
    }
  }

  return candidatePrices.length > 0 ? Math.min(...candidatePrices) : null;
}

function checkIsOpen(salon) {
  if (!salon) return true;
  if (salon.isActive === false || salon.deactivatedByAdmin === true || salon.isOpen === false || salon.status === "CLOSED") {
    return false;
  }
  const workingHours = salon.workingHours || salon.branches?.[0]?.workingHours;
  if (!Array.isArray(workingHours) || workingHours.length === 0) return true;

  const now = new Date();
  const dayOfWeek = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayWorking = workingHours.find((w) => w.day === dayOfWeek);
  if (!todayWorking || todayWorking.isOpen === false) return false;

  if (todayWorking.openTime && todayWorking.closeTime) {
    const [openH, openM] = todayWorking.openTime.split(":").map(Number);
    const [closeH, closeM] = todayWorking.closeTime.split(":").map(Number);
    const openMinutes = openH * 60 + (openM || 0);
    const closeMinutes = closeH * 60 + (closeM || 0);
    if (currentMinutes < openMinutes || currentMinutes >= closeMinutes) return false;
  }
  return true;
}

function SalonCard({ salon, onPress, isHorizontal = false, index = 0, variant = "default" }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const isOpen = checkIsOpen(salon);

  const ratingObj = typeof salon?.rating === "object" && salon?.rating !== null ? salon.rating : null;
  const rawAvg = typeof salon?.rating === "number"
    ? salon.rating
    : (ratingObj?.avgScore || ratingObj?.average || ratingObj?.score || salon?.avgScore || salon?.avgRating);
  const rawReviews = salon?.totalReviews ?? salon?.reviewCount ?? salon?.reviewsCount ?? ratingObj?.totalReviews ?? ratingObj?.reviewsCount ?? ratingObj?.count ?? (Array.isArray(salon?.reviews) ? salon.reviews.length : undefined);

  const numericRating = typeof rawAvg === "number" && !isNaN(rawAvg) && rawAvg > 0 ? rawAvg : 5.0;
  const ratingStr = numericRating.toFixed(1);
  const reviewsCount = typeof rawReviews === "number" ? rawReviews : 0;
  const isNew = reviewsCount === 0;
  const isTopRated = !isNew && numericRating >= 4.5;
  const coverImage = salon.coverImage || salon.image || DEMO_IMAGES[index % DEMO_IMAGES.length];
  const isFav = isFavorite(salon._id || salon.id);

  const address = (salon.address && typeof salon.address === "object" ? salon.address : null) || salon.branches?.[0]?.address;
  const rawAddress = getArea(address) || address?.city || salon.city || "";
  const rawDistance = salon.distance ?? salon.distanceKm ?? null;
  const distance = rawDistance == null ? null : typeof rawDistance === "number" ? `${rawDistance} km` : rawDistance;
  const lowestServicePrice = getLowestServicePrice(salon);

  const handlePress = useCallback(() => {
    if (onPress) onPress(salon);
  }, [salon, onPress]);

  const handleFavPress = useCallback(
    (e) => {
      e?.stopPropagation && e.stopPropagation();
      toggleFavorite(salon);
    },
    [toggleFavorite, salon]
  );

  const { theme, isDark } = useTheme();

  // ── Compact variant (list rows) ──────────────────────────────
  if (variant === "compact") {
    return (
      <BouncyButton
        style={s.compactCard}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`View ${salon.name}`}
      >
        <View style={s.compactImageWrap}>
          <Image source={coverImage} style={s.compactImage} contentFit="cover" placeholder={{ blurhash: BLURHASH }} transition={300} cachePolicy="memory-disk" recyclingKey={salon._id || salon.id} />
          {lowestServicePrice !== null && (
            <View style={s.pricePill}>
              <Text style={s.pricePillIcon}>✦</Text>
              <Text style={s.pricePillText}>₹{lowestServicePrice}</Text>
            </View>
          )}
        </View>
        <View style={s.compactInfo}>
          <Text style={s.compactName} numberOfLines={1}>{salon.name}</Text>
          <Text style={s.compactAddress} numberOfLines={1}>{rawAddress}</Text>
          <View style={s.compactMeta}>
            {isNew ? (
              <Text style={s.metaText}>New</Text>
            ) : (
              <View style={s.inlineRow}>
                <Ionicons name="star" size={10} color="#FBBF24" />
                <Text style={s.metaText}>{ratingStr}</Text>
              </View>
            )}
            {distance && (
              <View style={s.inlineRow}>
                <Ionicons name="location-outline" size={11} color={C.muted} />
                <Text style={s.metaText}>{distance}</Text>
              </View>
            )}
          </View>
        </View>
      </BouncyButton>
    );
  }

  // ── District Inset-Photo Luxury Editorial Card ──
  const cardBg = isDark ? (theme.surface || "#161423") : (theme.surface || "#FFFFFF");
  const cardBorder = isDark ? "rgba(167, 139, 250, 0.18)" : "rgba(94, 53, 177, 0.10)";
  const dividerColor = isDark ? "rgba(255, 255, 255, 0.07)" : "rgba(94, 53, 177, 0.08)";
  const titleColor = isDark ? "#FFFFFF" : (theme.ink || "#151226");
  const subColor = isDark ? "#9F99B8" : "#6D6782";
  const goldColor = theme.gold || "#F5C451";
  const mediaHeight = isHorizontal ? 146 : 176;

  return (
    <BouncyButton
      style={[
        s.card,
        isHorizontal ? s.horizontal : s.full,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
          shadowColor: isDark ? "#000000" : "#5E35B1",
          shadowOpacity: isDark ? 0.34 : 0.10,
        },
      ]}
      onPress={handlePress}
      activeOpacity={0.94}
    >
      {/* Inset Rounded Media Frame — clean & unobstructed */}
      <View style={[s.mediaWrap, { height: mediaHeight }]}>
        <Image
          source={coverImage}
          style={s.coverImage}
          contentFit="cover"
          placeholder={{ blurhash: BLURHASH }}
          transition={350}
          cachePolicy="memory-disk"
          recyclingKey={salon._id || salon.id}
        />

        {/* Subtle bottom depth vignette */}
        <LinearGradient
          colors={["transparent", "rgba(12, 10, 22, 0.28)"]}
          locations={[0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Only Favorite Heart on top-right so the photo breathes */}
        <AppleTouchable style={s.heartBtn} onPress={handleFavPress} scaleTo={0.88} hapticType="medium">
          <AnimatedHeart filled={isFav} size={16} />
        </AppleTouchable>
      </View>

      {/* Clean Editorial Info Block */}
      <View style={s.infoBody}>
        {/* Row 1: Salon Name + Inline Rating */}
        <View style={s.nameRow}>
          <Text style={[s.salonName, { color: titleColor }]} numberOfLines={1}>
            {salon.name}
          </Text>
          <View style={s.ratingInline}>
            <Ionicons name="star" size={12} color={goldColor} />
            <Text style={[s.ratingText, { color: titleColor }]}>
              {isNew ? "New" : ratingStr}
            </Text>
            {!isNew && reviewsCount > 0 && (
              <Text style={[s.reviewCount, { color: subColor }]}>({reviewsCount})</Text>
            )}
          </View>
        </View>

        {/* Row 2: Location & Distance */}
        <View style={s.locationRow}>
          <Ionicons name="location-outline" size={12} color={subColor} />
          <Text style={[s.locationText, { color: subColor }]} numberOfLines={1}>
            {rawAddress || "Nearby"}
            {distance ? ` • ${distance}` : ""}
          </Text>
        </View>

        {/* Row 3: Subtle Hairline Footer — Status/Badge + Starting Price */}
        <View style={[s.footerRow, { borderTopColor: dividerColor }]}>
          <View style={s.footerLeft}>
            <View style={[s.dot, { backgroundColor: isOpen ? "#34D399" : "#F87171" }]} />
            <Text style={[s.statusText, { color: isOpen ? "#34D399" : "#F87171" }]}>
              {isOpen ? "Open now" : "Closed"}
            </Text>
            {isTopRated ? (
              <>
                <View style={[s.metaDot, { backgroundColor: subColor }]} />
                <Text style={[s.topRatedInline, { color: goldColor }]}>Top Rated</Text>
              </>
            ) : null}
          </View>

          {lowestServicePrice !== null ? (
            <View style={s.priceInline}>
              <Text style={[s.priceFrom, { color: subColor }]}>Starts </Text>
              <Text style={[s.priceValue, { color: isDark ? goldColor : titleColor }]}>
                ₹{lowestServicePrice}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </BouncyButton>
  );
}

export default memo(SalonCard);

// ── Styles ─────────────────────────────────────────────────────
const CARD_RADIUS = 24;

const s = StyleSheet.create({
  // Inset-photo District luxury card
  card: {
    borderRadius: CARD_RADIUS,
    padding: 8,
    marginBottom: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 18,
    elevation: 5,
  },
  horizontal: {
    width: Math.round(SCREEN_WIDTH * 0.72),
    marginRight: 14,
  },
  full: {
    width: "100%",
  },
  mediaWrap: {
    width: "100%",
    borderRadius: 16,
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#1D1930",
  },
  coverImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  heartBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(15, 12, 28, 0.56)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },

  // Clean info body
  infoBody: {
    paddingHorizontal: 6,
    paddingTop: 10,
    paddingBottom: 4,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    gap: 8,
  },
  salonName: {
    fontFamily: "DMSans_700Bold",
    fontSize: 16,
    flex: 1,
    letterSpacing: -0.25,
  },
  ratingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingText: {
    fontSize: 12.5,
    fontFamily: "DMSans_700Bold",
  },
  reviewCount: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 10,
  },
  locationText: {
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    flex: 1,
  },

  // Hairline footer
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  statusText: {
    fontSize: 11.5,
    fontFamily: "DMSans_600SemiBold",
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    opacity: 0.55,
  },
  topRatedInline: {
    fontSize: 11,
    fontFamily: "DMSans_700Bold",
    letterSpacing: 0.2,
  },
  priceInline: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  priceFrom: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
  },
  priceValue: {
    fontSize: 13.5,
    fontFamily: "DMSans_700Bold",
  },

  // Shared
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  metaText: {
    color: C.muted,
    fontSize: 12,
    fontFamily: "DMSans_500Medium",
  },

  // Compact card (list variant)
  compactCard: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 76,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  compactImageWrap: {
    width: 58,
    height: 58,
    position: "relative",
  },
  compactImage: {
    width: 58,
    height: 58,
    borderRadius: 12,
    backgroundColor: C.lifted,
  },
  pricePill: {
    position: "absolute",
    right: -8,
    bottom: -6,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(15, 15, 13, 0.9)",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.18)",
    zIndex: 2,
  },
  pricePillIcon: {
    color: C.main,
    fontSize: 10,
  },
  pricePillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "Oswald_700Bold",
  },
  compactInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: 11,
    justifyContent: "center",
  },
  compactName: {
    fontFamily: FF.displayMedium,
    color: C.ink,
    fontSize: 14,
    marginBottom: 3,
    letterSpacing: 0.1,
  },
  compactAddress: {
    fontFamily: "DMSans_400Regular",
    color: C.muted,
    fontSize: 11,
    marginBottom: 6,
  },
  compactMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
