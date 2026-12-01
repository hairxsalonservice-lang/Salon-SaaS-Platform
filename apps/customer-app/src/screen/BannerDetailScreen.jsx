// src/screen/BannerDetailScreen.jsx
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Platform,
  Alert,
  Clipboard,
  StatusBar,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { C, S, FS, FW, R, TYPO, FONT_FAMILY } from "../theme";
import { useTheme } from "../context/ThemeContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocationStore } from "../store/useLocationStore";
import { cleanCityName } from "../services/locationService";
import ComingSoonLocation from "../components/ComingSoonLocation";
import LocationPickerModal from "../components/LocationPickerModal";

export default function BannerDetailScreen({ routeParams, onBack, navigate }) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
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
  const bottomInset = isAndroid ? Math.max(insets.bottom, 36) + 20 : Math.max(insets.bottom, 20) + 20;

  return (
    <View style={styles.container}>
      {/* Top Header Bar */}
      <View style={[styles.topHeader, { paddingTop: topInset + 8 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (onBack ? onBack() : navigate && navigate("Home"))}
          activeOpacity={0.8}
        >
          <Ionicons name="chevron-back" size={20} color={isDark ? "#F5F3F4" : C.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>OFFER DETAILS</Text>
        <View style={{ width: 40 }} />
      </View>

      {isCityEmpty ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 20, paddingBottom: 100 }}>
          <ComingSoonLocation
            city={selectedCity}
            onChangeLocation={() => setLocationModalVisible(true)}
            onSelectQuickCity={(c) => setSelectedCity(c)}
          />
        </ScrollView>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: S.xl }]}
        >
        {/* Banner Hero Image */}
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
          <View style={styles.tagBadge}>
            <Text style={styles.tagBadgeText}>{banner.tag || "PROMO OFFER"}</Text>
          </View>
        </View>

        {/* Title & Subtitle */}
        <View style={styles.titleSection}>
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
                size={16}
                color={copied ? C.textLight : C.ink}
              />
              <Text style={[styles.copyBtnText, copied && { color: C.textLight }]}>
                {copied ? "COPIED!" : "COPY CODE"}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Offer Details & Terms Section */}
        <View style={styles.detailsBlock}>
          <View style={styles.detailsHeader}>
            <Ionicons name="document-text-outline" size={18} color={C.main} />
            <Text style={styles.detailsHeaderTitle}>Offer Terms & Information</Text>
          </View>
          <Text style={styles.detailsBodyText}>
            {banner.details ||
              "Valid for verified salon bookings. Present this code or select it during checkout to claim your discount. Terms & conditions apply."}
          </Text>
        </View>

        {/* How to Redeem Steps */}
        <View style={styles.stepsCard}>
          <Text style={styles.stepsTitle}>How to Redeem</Text>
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
            <Ionicons name="arrow-forward" size={18} color={C.textLight} />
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
  const bg = isDark ? "#0A0A0A" : C.bg;
  const surface = isDark ? "#141414" : C.surface;
  const lifted = isDark ? "#1A1A1A" : C.lifted;
  const border = isDark ? "rgba(255,255,255,0.06)" : C.border;
  const ink = isDark ? "#F5F3F4" : C.ink;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    topHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: S.md,
      paddingTop: Platform.OS === "ios" ? 10 : 20,
      paddingBottom: S.sm,
      borderBottomWidth: 1,
      borderColor: border,
      backgroundColor: surface,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: R.md,
      backgroundColor: bg,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      ...TYPO.eyebrow,
      color: C.main,
      fontSize: 11,
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 32,
    },
    heroWrapper: {
      height: 210,
      borderRadius: 22,
      overflow: "hidden",
      position: "relative",
      marginBottom: 18,
      backgroundColor: surface,
    },
    heroImage: {
      width: "100%",
      height: "100%",
    },
    tagBadge: {
      position: "absolute",
      top: 12,
      left: 12,
      backgroundColor: "rgba(0, 0, 0, 0.62)",
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
    },
    tagBadgeText: {
      fontSize: 10.5,
      fontFamily: "Oswald_700Bold",
      color: C.textLight,
      letterSpacing: 0.8,
    },
    titleSection: {
      marginBottom: 18,
      paddingHorizontal: 2,
    },
    bannerTitle: {
      fontSize: 25,
      fontFamily: "Oswald_700Bold",
      color: ink,
      lineHeight: 31,
      marginBottom: 6,
    },
    bannerSub: {
      fontSize: 14.5,
      color: C.muted,
      lineHeight: 21,
    },
    voucherCard: {
      backgroundColor: isDark ? "rgba(255, 122, 154, 0.10)" : "rgba(255, 96, 130, 0.07)",
      borderRadius: 20,
      paddingHorizontal: 18,
      paddingVertical: 15,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: isDark ? "rgba(255, 122, 154, 0.35)" : "rgba(255, 96, 130, 0.32)",
      marginBottom: 20,
    },
    voucherLeft: {
      flex: 1,
    },
    voucherLabel: {
      fontSize: 10,
      fontFamily: "Oswald_700Bold",
      color: C.muted,
      letterSpacing: 1,
      marginBottom: 2,
    },
    voucherCode: {
      fontSize: 21,
      fontFamily: "Oswald_700Bold",
      color: C.main,
      letterSpacing: 1.2,
    },
    copyBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.1)" : "#FFFFFF",
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      gap: 6,
    },
    copyBtnSuccess: {
      backgroundColor: C.success,
    },
    copyBtnText: {
      fontSize: 12.5,
      fontFamily: "Oswald_700Bold",
      color: ink,
    },
    detailsBlock: {
      backgroundColor: isDark ? "#141416" : "#F6F5F7",
      borderRadius: 20,
      padding: 18,
      marginBottom: 20,
    },
    detailsHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 8,
    },
    detailsHeaderTitle: {
      fontSize: 15,
      fontFamily: "Oswald_600SemiBold",
      color: ink,
    },
    detailsBodyText: {
      fontSize: 13.5,
      color: C.body,
      lineHeight: 20,
    },
    stepsCard: {
      paddingHorizontal: 4,
      paddingVertical: 4,
      gap: 14,
    },
    stepsTitle: {
      fontSize: 16,
      fontFamily: "Oswald_600SemiBold",
      color: ink,
      marginBottom: 2,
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
      backgroundColor: isDark ? "rgba(255, 122, 154, 0.16)" : "rgba(255, 96, 130, 0.12)",
      alignItems: "center",
      justifyContent: "center",
    },
    stepNumText: {
      fontSize: 12.5,
      fontFamily: "Oswald_700Bold",
      color: C.main,
    },
    stepText: {
      flex: 1,
      fontSize: 13.5,
      color: C.body,
      lineHeight: 19,
    },
    bottomBar: {
      backgroundColor: surface,
      paddingHorizontal: S.md,
      paddingTop: S.md,
      borderTopWidth: 1,
      borderColor: border,
    },
    primaryCtaBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.main,
      paddingVertical: 14,
      borderRadius: R.md,
      gap: 8,
    },
    primaryCtaText: {
      fontSize: FS.body,
      fontFamily: "Oswald_700Bold",
      color: C.textLight,
    },
  });
}
