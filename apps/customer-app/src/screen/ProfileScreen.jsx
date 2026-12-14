// src/screen/ProfileScreen.jsx
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Platform,
  AppState,
  Alert,
  Share,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FF } from "../theme";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import { useFavorites } from "../context/FavoritesContext";
import { customerService } from "../services/customerService";
import DistrictAmbientAura from "../components/DistrictAmbientAura";
import VerifyEmailModal from "../components/VerifyEmailModal";

const MALE_AVATAR_ASSET = require("../../assets/male-avatar.png");
const FEMALE_AVATAR_ASSET = require("../../assets/female-avatar.png");

export default function ProfileScreen({ navigate, onScroll }) {
  const { user, isAuthenticated, logout, refreshProfile } = useAuth();
  const { theme, isDark, themeMode, themePreset, themePresets } = useTheme();
  const { favorites } = useFavorites();
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const topInset = Math.max(insets.top, isAndroid ? StatusBar.currentHeight || 24 : 12) + 8;

  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    customerService
      .getUnreadCount()
      .then((res) => {
        if (!active) return;
        const count = res?.data?.unreadCount ?? res?.data?.count ?? 0;
        setUnreadCount(Number(count) || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const mutedColor = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const goldColor = theme?.gold || (isDark ? "#F5C451" : "#E09F1F");
  const errorColor = theme?.error || (isDark ? "#FF6B6B" : "#D32F2F");
  const successColor = theme?.success || (isDark ? "#4ADE80" : "#2E7D32");
  const onPrimary = theme?.onPrimary || "#FFFFFF";

  const isVerified = Boolean(user?.isEmailVerified || user?.email_verified);

  useEffect(() => {
    if (!isAuthenticated || !refreshProfile) return;
    refreshProfile();
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState === "active") refreshProfile();
    });
    return () => subscription.remove();
  }, [isAuthenticated, refreshProfile]);

  useEffect(() => {
    if (!isAuthenticated || isVerified || !refreshProfile) return;
    const interval = setInterval(() => {
      refreshProfile();
    }, 4000);
    return () => clearInterval(interval);
  }, [isAuthenticated, isVerified, refreshProfile]);

  const handleShareApp = async () => {
    try {
      await Share.share({
        message: "Book your luxury salon appointments on HairX! Download now: https://hairxsalon.com",
      });
    } catch (error) {
      console.log(error.message);
    }
  };

  const handleLogoutPress = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      { text: "Logout", style: "destructive", onPress: logout },
    ]);
  };

  const resolveProfileAvatarSource = (userData) => {
    if (userData?.avatarUrl && typeof userData.avatarUrl === "string" && userData.avatarUrl.trim().length > 0) {
      return { uri: userData.avatarUrl.trim() };
    }
    const g = (userData?.gender || userData?.sex || userData?.genderPreference || "").toString().toLowerCase().trim();
    if (g === "female" || g === "women" || g === "woman" || g === "f") {
      return FEMALE_AVATAR_ASSET;
    }
    return MALE_AVATAR_ASSET;
  };

  const resolveUserName = (userData) => {
    if (!isAuthenticated) return "Welcome Guest";
    if (userData?.name && userData.name.trim().length > 0) {
      return userData.name.trim();
    }
    if (userData?.email && userData.email.includes("@")) {
      const emailPrefix = userData.email.split("@")[0];
      return emailPrefix.charAt(0).toUpperCase() + emailPrefix.slice(1);
    }
    return "User Account";
  };

  const userAvatarSource = resolveProfileAvatarSource(user);
  const userName = resolveUserName(user);
  const userEmail = isAuthenticated
    ? user?.email || ""
    : "Sign in to manage bookings & saved salons";

  const renderMenuRow = ({ icon, iconColor, title, subtitle, onPress, isLast = false }) => (
    <TouchableOpacity
      style={[styles.menuRow, !isLast && styles.menuRowDivider]}
      onPress={() => {
        triggerHaptic("selection");
        onPress && onPress();
      }}
      activeOpacity={0.7}
    >
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={20} color={iconColor || primary} />
      </View>
      <View style={styles.menuTextCol}>
        <Text style={styles.menuTitle}>{title}</Text>
        {subtitle ? <Text style={styles.menuSub}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={mutedColor} />
    </TouchableOpacity>
  );

  const activePresetLabel = themePresets?.[themePreset]?.label || "Electric Iris";
  const activeModeLabel = themeMode === "system" ? "System" : themeMode === "dark" ? "Dark" : "Light";

  return (
    <View style={styles.container}>
      <DistrictAmbientAura isDark={isDark} height={360} variant="profile" />
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor="transparent" translucent />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: topInset }]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {/* Minimal Top Header */}
        <View style={styles.topBar}>
          <Text style={styles.screenTitle}>Profile</Text>

          <View style={styles.topRightActions}>
            <TouchableOpacity
              style={styles.iconCircleBtn}
              onPress={() => {
                triggerHaptic("selection");
                navigate && navigate("NotificationCenter");
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="notifications-outline" size={20} color={inkColor} />
              {unreadCount > 0 && <View style={styles.redBadgeDot} />}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconCircleBtn}
              onPress={() => {
                triggerHaptic("selection");
                navigate && navigate("SavedSalons");
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="heart-outline" size={20} color={inkColor} />
              {favorites.length > 0 && <View style={styles.favBadgeDot} />}
            </TouchableOpacity>
          </View>
        </View>

        {/* Centered Profile Identity */}
        <View style={styles.profileHero}>
          <TouchableOpacity
            style={styles.avatarWrap}
            onPress={() => (isAuthenticated ? navigate && navigate("EditProfile") : navigate && navigate("Login"))}
            activeOpacity={0.85}
          >
            <Image source={userAvatarSource} style={styles.avatarImage} contentFit="cover" />
            <View style={styles.editBadge}>
              <Ionicons name="pencil" size={11} color={onPrimary} />
            </View>
          </TouchableOpacity>

          <View style={styles.nameRow}>
            <Text style={styles.userNameText} numberOfLines={1}>{userName}</Text>
            {isAuthenticated && isVerified && (
              <Ionicons name="checkmark-circle" size={16} color={successColor} />
            )}
          </View>

          <Text style={styles.userSubtext} numberOfLines={1}>{userEmail}</Text>

          {isAuthenticated ? (
            <View style={styles.heroChipsRow}>
              <TouchableOpacity
                style={styles.editProfilePill}
                onPress={() => navigate && navigate("EditProfile")}
                activeOpacity={0.8}
              >
                <Ionicons name="create-outline" size={14} color={primary} />
                <Text style={styles.editProfilePillText}>Edit Profile</Text>
              </TouchableOpacity>

              {!isVerified && (
                <TouchableOpacity
                  style={styles.verifyPromptPill}
                  onPress={() => setShowVerifyModal(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="mail-unread-outline" size={14} color={goldColor} />
                  <Text style={styles.verifyPromptText}>Verify Email</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.authButtonsRow}>
              <TouchableOpacity
                style={styles.primaryAuthBtn}
                onPress={() => navigate && navigate("Login")}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryAuthBtnText}>Sign In</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryAuthBtn}
                onPress={() => navigate && navigate("Register")}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryAuthBtnText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Unified Quick Bar */}
        <View style={styles.quickBar}>
          <TouchableOpacity
            style={styles.quickBarItem}
            onPress={() => {
              triggerHaptic("selection");
              navigate && navigate("Bookings");
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="calendar-outline" size={20} color={primary} />
            <Text style={styles.quickBarLabel}>Bookings</Text>
          </TouchableOpacity>

          <View style={styles.quickBarDivider} />

          <TouchableOpacity
            style={styles.quickBarItem}
            onPress={() => {
              triggerHaptic("selection");
              navigate && navigate("SavedSalons");
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="heart-outline" size={20} color={isDark ? "#D464B8" : "#C048A0"} />
            <Text style={styles.quickBarLabel}>
              Saved{favorites.length > 0 ? ` (${favorites.length})` : ""}
            </Text>
          </TouchableOpacity>

          <View style={styles.quickBarDivider} />

          <TouchableOpacity
            style={styles.quickBarItem}
            onPress={() => {
              triggerHaptic("selection");
              handleShareApp();
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="share-social-outline" size={20} color={goldColor} />
            <Text style={styles.quickBarLabel}>Share</Text>
          </TouchableOpacity>
        </View>

        {/* Account Section */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.groupedCard}>
          {renderMenuRow({
            icon: "time-outline",
            iconColor: primary,
            title: "Appointment History",
            subtitle: "Past and upcoming salon visits",
            onPress: () => navigate && navigate("Bookings"),
          })}
          {renderMenuRow({
            icon: "lock-closed-outline",
            iconColor: goldColor,
            title: "Change Password",
            subtitle: "Update your security credentials",
            onPress: () => (isAuthenticated ? navigate && navigate("EditProfile") : navigate && navigate("Login")),
          })}
          {renderMenuRow({
            icon: "gift-outline",
            iconColor: isDark ? "#D464B8" : "#C048A0",
            title: "Invite Friends",
            subtitle: "Share HairX and earn rewards",
            onPress: () => navigate && navigate("InviteFriends"),
            isLast: true,
          })}
        </View>

        {/* Support & Experience Section */}
        <Text style={styles.sectionLabel}>SUPPORT & APP</Text>
        <View style={styles.groupedCard}>
          {renderMenuRow({
            icon: "color-palette-outline",
            iconColor: primary,
            title: "Appearance & Theme",
            subtitle: `${activePresetLabel} • ${activeModeLabel}`,
            onPress: () => navigate && navigate("Appearance"),
          })}
          {renderMenuRow({
            icon: "help-circle-outline",
            iconColor: isDark ? "#64B5F6" : "#2563EB",
            title: "FAQs & Support",
            subtitle: "Answers to common questions",
            onPress: () => navigate && navigate("Support"),
          })}
          {renderMenuRow({
            icon: "information-circle-outline",
            iconColor: primary,
            title: "About HairX",
            subtitle: "Our story and studio network",
            onPress: () => navigate && navigate("About"),
          })}
          {Platform.OS === "ios" &&
            renderMenuRow({
              icon: "bag-handle-outline",
              iconColor: primary,
              title: "HairX Shop",
              subtitle: "Salon-grade essentials • Coming Soon",
              onPress: () => navigate && navigate("Shop"),
            })}
          {renderMenuRow({
            icon: "sparkles-outline",
            iconColor: goldColor,
            title: "App Tour",
            subtitle: "Preview the onboarding pages",
            onPress: () => navigate && navigate("Onboarding", { fromProfile: true }),
            isLast: true,
          })}
        </View>

        {/* Clean Session Button */}
        <TouchableOpacity
          style={[
            styles.sessionBtn,
            isAuthenticated ? styles.logoutBtn : styles.loginBtn,
          ]}
          onPress={() => {
            triggerHaptic("selection");
            if (isAuthenticated) handleLogoutPress();
            else navigate && navigate("Login");
          }}
          activeOpacity={0.78}
        >
          <Ionicons
            name={isAuthenticated ? "log-out-outline" : "log-in-outline"}
            size={18}
            color={isAuthenticated ? errorColor : primary}
          />
          <Text
            style={[
              styles.sessionBtnText,
              { color: isAuthenticated ? errorColor : primary },
            ]}
          >
            {isAuthenticated ? "Sign Out" : "Sign In"}
          </Text>
        </TouchableOpacity>

        <Text style={styles.versionFooter}>HairX • v1.0.1</Text>
      </ScrollView>

      <VerifyEmailModal
        visible={showVerifyModal}
        email={user?.email}
        onClose={() => setShowVerifyModal(false)}
        onVerified={() => setShowVerifyModal(false)}
      />
    </View>
  );
}

function getStyles(theme, isDark) {
  const bg = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = theme?.surface || (isDark ? "#151421" : "#FFFFFF");
  const surfaceStrong = theme?.surfaceStrong || (isDark ? "#1D1B2B" : "#F1EEF8");
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const muted = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const mutedSoft = theme?.mutedSoft || (isDark ? "#635E75" : "#9B96A8");
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const border = theme?.hairline || (isDark ? "rgba(255,255,255,0.08)" : "#EAE6F3");
  const error = theme?.error || (isDark ? "#FF6B6B" : "#D32F2F");
  const gold = theme?.gold || (isDark ? "#F5C451" : "#E09F1F");

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 120,
    },

    // ── Top Bar ──────────────────────────────────────────────
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    screenTitle: {
      fontFamily: FF.display,
      fontSize: 30,
      color: ink,
      letterSpacing: 0.2,
    },
    topRightActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    iconCircleBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: isDark ? "rgba(21, 20, 33, 0.78)" : "rgba(255, 255, 255, 0.9)",
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
    },
    redBadgeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: error,
      position: "absolute",
      top: 9,
      right: 10,
    },
    favBadgeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: primary,
      position: "absolute",
      top: 9,
      right: 10,
    },

    // ── Centered Profile Hero ────────────────────────────────
    profileHero: {
      alignItems: "center",
      paddingVertical: 14,
      marginBottom: 14,
    },
    avatarWrap: {
      width: 82,
      height: 82,
      borderRadius: 41,
      position: "relative",
      backgroundColor: surfaceStrong,
      borderWidth: 2.5,
      borderColor: primary,
      marginBottom: 12,
      shadowColor: primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.35 : 0.16,
      shadowRadius: 16,
      elevation: 5,
    },
    avatarImage: {
      width: "100%",
      height: "100%",
      borderRadius: 39,
    },
    editBadge: {
      position: "absolute",
      bottom: 0,
      right: 0,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: primary,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: bg,
    },
    nameRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    userNameText: {
      fontFamily: FF.display,
      fontSize: 22,
      color: ink,
      letterSpacing: 0.2,
    },
    userSubtext: {
      fontSize: 13.5,
      fontFamily: "DMSans_400Regular",
      color: muted,
      marginTop: 3,
      textAlign: "center",
    },
    heroChipsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 12,
    },
    editProfilePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 9999,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
    },
    editProfilePillText: {
      fontSize: 12.5,
      fontFamily: "DMSans_600SemiBold",
      color: primary,
    },
    verifyPromptPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9999,
      backgroundColor: isDark ? "rgba(245, 196, 81, 0.14)" : "rgba(224, 159, 31, 0.12)",
      borderWidth: 1,
      borderColor: isDark ? "rgba(245, 196, 81, 0.3)" : "rgba(224, 159, 31, 0.3)",
    },
    verifyPromptText: {
      fontSize: 12,
      fontFamily: "DMSans_600SemiBold",
      color: gold,
    },
    authButtonsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
      width: "100%",
      paddingHorizontal: 12,
    },
    primaryAuthBtn: {
      flex: 1,
      backgroundColor: primary,
      alignItems: "center",
      justifyContent: "center",
      height: 44,
      borderRadius: 14,
      shadowColor: primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.3 : 0.2,
      shadowRadius: 12,
      elevation: 4,
    },
    primaryAuthBtnText: {
      color: onPrimary,
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
    },
    secondaryAuthBtn: {
      flex: 1,
      backgroundColor: surface,
      alignItems: "center",
      justifyContent: "center",
      height: 44,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: border,
    },
    secondaryAuthBtnText: {
      color: ink,
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
    },

    // ── Unified Quick Bar ────────────────────────────────────
    quickBar: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      paddingVertical: 14,
      marginBottom: 16,
    },
    quickBarItem: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
    },
    quickBarDivider: {
      width: 1,
      height: 28,
      backgroundColor: border,
    },
    quickBarLabel: {
      fontSize: 12.5,
      fontFamily: "DMSans_600SemiBold",
      color: ink,
    },

    // ── Appearance Card ──────────────────────────────────────
    themeCard: {
      backgroundColor: surface,
      borderRadius: 18,
      padding: 14,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: border,
    },
    themeHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginBottom: 10,
    },
    themeTitle: {
      fontSize: 13.5,
      fontFamily: "DMSans_600SemiBold",
      color: ink,
    },
    themeSegmentRow: {
      flexDirection: "row",
      backgroundColor: surfaceStrong,
      borderRadius: 12,
      padding: 4,
    },
    themeTab: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      borderRadius: 9,
      gap: 6,
    },
    themeTabActive: {
      backgroundColor: primary,
    },
    themeTabLabel: {
      fontSize: 12.5,
      fontFamily: "DMSans_500Medium",
      color: muted,
    },
    themeTabLabelActive: {
      color: onPrimary,
      fontFamily: "DMSans_600SemiBold",
    },
    presetSection: {
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    presetLabel: {
      fontSize: 10,
      fontFamily: "Oswald_600SemiBold",
      color: muted,
      letterSpacing: 1.2,
      marginBottom: 9,
    },
    presetRow: {
      flexDirection: "row",
      gap: 8,
    },
    presetChip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: border,
      backgroundColor: "transparent",
    },
    presetSwatch: {
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
    },
    presetChipText: {
      fontSize: 11.5,
      fontFamily: "DMSans_500Medium",
      color: muted,
    },

    // ── Grouped Menu Cards ───────────────────────────────────
    sectionLabel: {
      fontSize: 10.5,
      fontFamily: "Oswald_600SemiBold",
      color: muted,
      letterSpacing: 1.4,
      marginBottom: 8,
      marginLeft: 4,
    },
    groupedCard: {
      backgroundColor: surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 20,
      overflow: "hidden",
    },
    menuRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 14,
      paddingHorizontal: 15,
    },
    menuRowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    menuIconWrap: {
      width: 32,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    menuTextCol: {
      flex: 1,
    },
    menuTitle: {
      fontSize: 14.5,
      fontFamily: "DMSans_600SemiBold",
      color: ink,
      marginBottom: 1,
    },
    menuSub: {
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      color: muted,
    },

    // ── Session Button ───────────────────────────────────────
    sessionBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: 48,
      borderRadius: 16,
      borderWidth: 1,
    },
    logoutBtn: {
      backgroundColor: isDark ? "rgba(255, 107, 107, 0.10)" : "rgba(211, 47, 47, 0.06)",
      borderColor: isDark ? "rgba(255, 107, 107, 0.25)" : "rgba(211, 47, 47, 0.2)",
    },
    loginBtn: {
      backgroundColor: isDark ? "rgba(124, 92, 255, 0.12)" : "rgba(94, 53, 177, 0.08)",
      borderColor: isDark ? "rgba(124, 92, 255, 0.3)" : "rgba(94, 53, 177, 0.22)",
    },
    sessionBtnText: {
      fontSize: 14.5,
      fontFamily: "DMSans_600SemiBold",
    },
    versionFooter: {
      fontSize: 11.5,
      fontFamily: "DMSans_400Regular",
      color: mutedSoft,
      textAlign: "center",
      marginTop: 16,
    },
  });
}
