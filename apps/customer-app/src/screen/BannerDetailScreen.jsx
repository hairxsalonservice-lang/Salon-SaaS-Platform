// src/screen/BannerDetailScreen.jsx
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Clipboard,
  StatusBar,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { S, R } from "../theme";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocationStore } from "../store/useLocationStore";
import { cleanCityName } from "../services/locationService";
import DistrictAmbientAura from "../components/DistrictAmbientAura";
import ComingSoonLocation from "../components/ComingSoonLocation";
import LocationPickerModal from "../components/LocationPickerModal";

export default function BannerDetailScreen({ routeParams, onBack, navigate }) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme?.gold || "#F5C451";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const selectedCity = useLocationStore((state) => state.selectedCity);
  const setSelectedCity = useLocationStore((state) => state.setSelectedCity);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const LIVE_CITIES = ["brahmapur", "bhubaneswar"];
  const isCityEmpty = selectedCity && !LIVE_CITIES.includes(cleanCityName(selectedCity).toLowerCase());

  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const banner = routeParams?.banner || {
    title: "Luxury Salon Experience",
    subtitle: "Enjoy premium beauty treatments",
    tag: "EXCLUSIVE DEAL",
    promoCode: "FIRST20",
    details:
      "Valid on all haircut, facial, and styling treatments. Applicable on appointments booked via the app. Cannot be combined with other offers.",
    image:
      "https://images.unsplash.com/photo-1560066984-138dadb4c035?q=80&w=800&auto=format&fit=crop",
    cta: "Claim Offer",
  };

  const handleCopyCode = () => {
    if (banner.promoCode) {
      triggerHaptic("success");
      Clipboard.setString(banner.promoCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleApplyOffer = () => {
    const salonTargetId = banner.salonId || (banner.targetType === "SALON" ? banner.targetId : null);
    if (salonTargetId) {
      if (navigate) navigate("SalonDetail", { salon: { _id: salonTargetId } });
      return;
    }
    if (banner.targetType === "CATEGORY" && banner.category) {
      if (navigate) navigate("Explore", { category: banner.category });
      return;
    }
    if (navigate) navigate("Explore", { search: banner.promoCode || "" });
  };

  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const topInset = Math.max(insets.top, isAndroid ? (StatusBar.currentHeight || 24) : 0);

  return (
    <View style={styles.container}>
      {isCityEmpty ? (
        <>
          <DistrictAmbientAura isDark={isDark} height={420} variant="banner" />
          <View style={[styles.topHeader, { paddingTop: topInset + 8 }]}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => (onBack ? onBack() : navigate && navigate("Home"))}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color={inkColor} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 20, paddingBottom: 100 }}>
            <ComingSoonLocation
              city={selectedCity}
              onChangeLocation={() => setLocationModalVisible(true)}
              onSelectQuickCity={(c) => setSelectedCity(c)}
            />
          </ScrollView>
        </>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Edge-to-Edge Hero Cover */}
          <View style={styles.heroWrapper}>
            <Image
              source={{
                uri:
                  (!imgFailed && (banner.imageUrl || banner.image || banner.photoUrl)) ||
                  "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?q=80&w=1000&fit=crop&fm=jpg",
              }}
              style={styles.heroImage}
              contentFit="cover"
              placeholder={{ blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH" }}
              transition={300}
              onError={() => {
                if (!imgFailed) setImgFailed(true);
              }}
            />
            <LinearGradient
              colors={["rgba(12, 10, 22, 0.50)", "transparent", "rgba(12, 11, 19, 0.62)"]}
              locations={[0, 0.45, 1]}
              style={StyleSheet.absoluteFill}
            />

            {/* Floating Back & Discount Badges */}
            <View style={[styles.heroTopRow, { top: topInset + 10 }]}>
              <TouchableOpacity
                style={styles.heroGlassBack}
                onPress={() => (onBack ? onBack() : navigate && navigate("Home"))}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
              </TouchableOpacity>

              {banner.discountPercentage ? (
                <LinearGradient
                  colors={["#FFE28A", "#F5C451", "#DDA120"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.discountBadge}
                >
                  <Ionicons name="flash" size={11} color="#140F28" />
                  <Text style={styles.discountBadgeText}>{banner.discountPercentage}% OFF</Text>
                </LinearGradient>
              ) : null}
            </View>

            <View style={styles.heroBottomTag}>
              <View style={styles.tagBadge}>
                <Text style={styles.tagBadgeText}>{(banner.tag || "EXCLUSIVE OFFER").toUpperCase()}</Text>
              </View>
            </View>
          </View>

          {/* Seamless Curved Content Sheet */}
          <View style={styles.contentSheet}>
            {/* Title & Subtitle */}
            <View style={styles.titleSection}>
              {banner.salonName ? (
                <Text style={styles.salonEyebrow}>{banner.salonName.toUpperCase()}</Text>
              ) : null}
              <Text style={styles.bannerTitle}>{banner.title}</Text>
              {banner.subtitle ? (
                <Text style={styles.bannerSub}>{banner.subtitle}</Text>
              ) : null}
            </View>

            {/* Promo Voucher Box */}
            {banner.promoCode ? (
              <View style={styles.voucherCard}>
                <View style={styles.voucherLeft}>
                  <Text style={styles.voucherLabel}>PROMO CODE</Text>
                  <Text style={styles.voucherCode}>{banner.promoCode}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.copyBtn, copied && styles.copyBtnSuccess]}
                  onPress={handleCopyCode}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={copied ? "checkmark-circle" : "copy-outline"}
                    size={15}
                    color={copied ? "#FFFFFF" : (isDark ? "#140F28" : primary)}
                  />
                  <Text style={[styles.copyBtnText, copied && { color: "#FFFFFF" }]}>
                    {copied ? "COPIED" : "COPY"}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Open Terms Section */}
            <View style={styles.openSection}>
              <Text style={styles.openSectionTitle}>Offer Details &amp; Conditions</Text>
              <Text style={styles.detailsBodyText}>
                {banner.details ||
                  "Valid for verified salon bookings. Present this code or select it during checkout to claim your discount. Terms & conditions apply."}
              </Text>

              {(Number(banner.minBill) > 0 || Number(banner.maxDiscount) > 0 || banner.customerLimit || banner.startDate || banner.endDate) && (
                <View style={{ marginTop: 12, gap: 6 }}>
                  {Number(banner.minBill) > 0 && (
                    <Text style={styles.detailsBodyText}>• Minimum Bill: ₹{banner.minBill}</Text>
                  )}
                  {Number(banner.maxDiscount) > 0 && (
                    <Text style={styles.detailsBodyText}>• Maximum Discount Cap: ₹{banner.maxDiscount}</Text>
                  )}
                  {banner.customerLimit ? (
                    <Text style={styles.detailsBodyText}>• Limited to {banner.customerLimit} customers</Text>
                  ) : null}
                  {(banner.startDate || banner.endDate) && (
                    <Text style={styles.detailsBodyText}>
                      • Valid: {banner.startDate ? new Date(banner.startDate).toLocaleDateString() : "Now"} – {banner.endDate ? new Date(banner.endDate).toLocaleDateString() : "Limited time"}
                    </Text>
                  )}
                </View>
              )}

              {Array.isArray(banner.termsAndConditions) && banner.termsAndConditions.length > 0 && (
                <View style={{ marginTop: 12, gap: 6 }}>
                  <Text style={[styles.openSectionTitle, { fontSize: 15 }]}>Terms &amp; Conditions</Text>
                  {banner.termsAndConditions.map((term, idx) => (
                    <Text key={idx} style={styles.detailsBodyText}>
                      {idx + 1}. {term}
                    </Text>
                  ))}
                  {banner.customTermsNote ? (
                    <Text style={styles.detailsBodyText}>• {banner.customTermsNote}</Text>
                  ) : null}
                </View>
              )}
            </View>

            <View style={styles.sectionDivider} />

            {/* Open How to Redeem Steps */}
            <View style={styles.stepsCard}>
              <Text style={styles.openSectionTitle}>How to Redeem</Text>
              <View style={styles.stepRow}>
                <View style={styles.stepNumCircle}>
                  <Text style={styles.stepNumText}>1</Text>
                </View>
                <Text style={styles.stepText}>Tap the button below to browse verified salons.</Text>
              </View>

              <View style={styles.stepRow}>
                <View style={styles.stepNumCircle}>
                  <Text style={styles.stepNumText}>2</Text>
                </View>
                <Text style={styles.stepText}>
                  Select your desired luxury services and preferred appointment slot.
                </Text>
              </View>

              <View style={styles.stepRow}>
                <View style={styles.stepNumCircle}>
                  <Text style={styles.stepNumText}>3</Text>
                </View>
                <Text style={styles.stepText}>
                  Apply code {banner.promoCode ? `"${banner.promoCode}"` : "at checkout"} to enjoy instant discount.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      )}

      {/* Bottom CTA Bar — only shown for salon-targeted offers */}
      {!isCityEmpty && !(banner.isGlobal || (!banner.salonId && banner.targetType !== "SALON")) && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, S.md) }]}>
          <TouchableOpacity
            style={styles.primaryCtaBtn}
            onPress={handleApplyOffer}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryCtaText}>
              {banner.salonName
                ? `Book at ${banner.salonName}`
                : banner.promoCode
                ? `Book Now with ${banner.promoCode}`
                : banner.salonId || banner.targetType === "SALON"
                ? banner.ctaText || "Book at This Salon"
                : "Explore Salons"}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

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

function getStyles(theme, isDark) {
  const bg = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = isDark ? "#161424" : "#FFFFFF";
  const border = isDark ? "rgba(167, 139, 250, 0.20)" : "rgba(94, 53, 177, 0.11)";
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const muted = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");
  const body = isDark ? "#D2CCE8" : "#3E3852";
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme?.gold || "#F5C451";

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    topHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 18,
      paddingBottom: 10,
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
    },
    headerPill: {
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
    headerDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    headerTitle: {
      fontFamily: "DMSans_700Bold",
      color: ink,
      fontSize: 11,
      letterSpacing: 0.8,
    },
    scrollContent: {
      paddingBottom: 40,
    },
    heroWrapper: {
      height: 290,
      width: "100%",
      position: "relative",
      overflow: "hidden",
      backgroundColor: surface,
    },
    heroImage: {
      width: "100%",
      height: "100%",
    },
    heroTopRow: {
      position: "absolute",
      left: 16,
      right: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      zIndex: 4,
    },
    heroGlassBack: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: "rgba(12, 10, 24, 0.54)",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.22)",
      alignItems: "center",
      justifyContent: "center",
    },
    heroBottomTag: {
      position: "absolute",
      left: 18,
      bottom: 38,
      zIndex: 4,
    },
    contentSheet: {
      marginTop: -24,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      backgroundColor: bg,
      paddingTop: 22,
      paddingHorizontal: 20,
    },
    tagBadge: {
      backgroundColor: "rgba(15, 12, 28, 0.72)",
      borderWidth: 1,
      borderColor: "rgba(198, 182, 255, 0.28)",
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
    },
    tagBadgeText: {
      fontSize: 10,
      fontFamily: "DMSans_700Bold",
      color: "#FFFFFF",
      letterSpacing: 0.9,
    },
    discountBadge: {
      paddingHorizontal: 11,
      paddingVertical: 5.5,
      borderRadius: 999,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    discountBadgeText: {
      fontSize: 11,
      fontFamily: "DMSans_700Bold",
      color: "#140F28",
      letterSpacing: 0.4,
    },
    titleSection: {
      marginBottom: 18,
    },
    salonEyebrow: {
      fontSize: 11,
      fontFamily: "DMSans_700Bold",
      color: primary,
      letterSpacing: 1.1,
      marginBottom: 4,
    },
    bannerTitle: {
      fontSize: 24,
      fontFamily: "DMSans_700Bold",
      color: ink,
      lineHeight: 30,
      letterSpacing: -0.4,
      marginBottom: 6,
    },
    bannerSub: {
      fontSize: 14,
      fontFamily: "DMSans_400Regular",
      color: muted,
      lineHeight: 20,
    },
    voucherCard: {
      backgroundColor: isDark ? "rgba(245, 196, 81, 0.08)" : "rgba(94, 53, 177, 0.06)",
      borderRadius: 20,
      paddingHorizontal: 18,
      paddingVertical: 15,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: isDark ? "rgba(245, 196, 81, 0.45)" : "rgba(94, 53, 177, 0.28)",
      marginBottom: 20,
    },
    voucherLeft: {
      flex: 1,
    },
    voucherLabel: {
      fontSize: 10,
      fontFamily: "DMSans_700Bold",
      color: muted,
      letterSpacing: 1,
      marginBottom: 3,
    },
    voucherCode: {
      fontSize: 21,
      fontFamily: "DMSans_700Bold",
      color: isDark ? gold : primary,
      letterSpacing: 1.2,
    },
    copyBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "#FFFFFF" : "rgba(94, 53, 177, 0.10)",
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      gap: 6,
    },
    copyBtnSuccess: {
      backgroundColor: "#34D399",
    },
    copyBtnText: {
      fontSize: 12,
      fontFamily: "DMSans_700Bold",
      color: isDark ? "#140F28" : primary,
    },
    openSection: {
      marginBottom: 18,
    },
    openSectionTitle: {
      fontSize: 15.5,
      fontFamily: "DMSans_700Bold",
      color: ink,
      marginBottom: 8,
      letterSpacing: -0.2,
    },
    sectionDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: border,
      marginBottom: 18,
    },
    detailsBodyText: {
      fontSize: 13.5,
      fontFamily: "DMSans_400Regular",
      color: body,
      lineHeight: 20,
    },
    stepsCard: {
      gap: 14,
    },
    stepRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    stepNumCircle: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: isDark ? "rgba(124, 92, 255, 0.16)" : "rgba(94, 53, 177, 0.09)",
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    stepNumText: {
      fontSize: 12.5,
      fontFamily: "DMSans_700Bold",
      color: primary,
    },
    stepText: {
      flex: 1,
      fontSize: 13.5,
      fontFamily: "DMSans_400Regular",
      color: body,
      lineHeight: 19,
    },
    bottomBar: {
      backgroundColor: isDark ? "rgba(18, 16, 29, 0.96)" : "rgba(255, 255, 255, 0.96)",
      paddingHorizontal: S.md,
      paddingTop: 14,
      borderTopWidth: 1,
      borderColor: border,
    },
    primaryCtaBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: primary,
      height: 52,
      borderRadius: 999,
      gap: 8,
      shadowColor: primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.34,
      shadowRadius: 12,
      elevation: 6,
    },
    primaryCtaText: {
      fontSize: 15.5,
      fontFamily: "DMSans_700Bold",
      color: "#FFFFFF",
      letterSpacing: 0.2,
    },
  });
}
