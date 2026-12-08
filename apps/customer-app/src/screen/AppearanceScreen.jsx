// src/screen/AppearanceScreen.jsx
import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FF } from "../theme";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import DistrictAmbientAura from "../components/DistrictAmbientAura";

export default function AppearanceScreen({ goBack }) {
  const {
    theme,
    isDark,
    themeMode,
    setThemeMode,
    themePreset,
    setThemePreset,
    themePresets,
  } = useTheme();

  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const topInset = Math.max(insets.top, isAndroid ? StatusBar.currentHeight || 24 : 12) + 8;
  const bottomInset = isAndroid ? Math.max(insets.bottom, 28) + 16 : Math.max(insets.bottom, 20) + 16;

  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const mutedColor = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const activePreset = themePresets?.[themePreset] || Object.values(themePresets || {})[0];

  return (
    <View style={styles.container}>
      <DistrictAmbientAura isDark={isDark} height={400} variant="appearance" />
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor="transparent"
        translucent
      />

      {/* Top Navigation Bar */}
      <View style={[styles.topBar, { paddingTop: topInset }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            triggerHaptic("selection");
            goBack && goBack();
          }}
          activeOpacity={0.75}
        >
          <Ionicons name="arrow-back" size={20} color={inkColor} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Appearance</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Live Preview Card */}
        <View style={styles.previewCard}>
          <View style={styles.previewTopRow}>
            <View style={[styles.previewBadge, { backgroundColor: primary + "1F" }]}>
              <Ionicons name="sparkles" size={13} color={primary} />
              <Text style={[styles.previewBadgeText, { color: primary }]}>
                {activePreset?.label || "Electric Iris"}
              </Text>
            </View>
            <Text style={styles.previewModeTag}>
              {isDark ? "Dark Mode" : "Light Mode"}
            </Text>
          </View>

          <Text style={styles.previewTitle}>Live Studio Preview</Text>
          <Text style={styles.previewSub}>
            Buttons, highlights, icons, and the ambient studio glow adapt instantly across HairX.
          </Text>

          <View style={styles.previewActionRow}>
            <View style={[styles.previewPrimaryBtn, { backgroundColor: primary }]}>
              <Text style={[styles.previewPrimaryBtnText, { color: onPrimary }]}>
                Book Appointment
              </Text>
            </View>
            <View style={styles.previewSecondaryPill}>
              <Ionicons name="heart" size={16} color={primary} />
            </View>
          </View>
        </View>

        {/* Display Mode Section */}
        <Text style={styles.sectionLabel}>DISPLAY MODE</Text>
        <View style={styles.modeCard}>
          <View style={styles.themeSegmentRow}>
            {[
              { key: "light", label: "Light", icon: "sunny" },
              { key: "dark", label: "Dark", icon: "moon" },
              { key: "system", label: "System", icon: "phone-portrait-outline" },
            ].map((opt) => {
              const active = themeMode === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.themeTab, active && styles.themeTabActive]}
                  onPress={() => {
                    triggerHaptic("selection");
                    setThemeMode(opt.key);
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name={opt.icon} size={15} color={active ? onPrimary : mutedColor} />
                  <Text style={[styles.themeTabLabel, active && styles.themeTabLabelActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Theme Palette Section */}
        <Text style={styles.sectionLabel}>THEME PALETTE</Text>
        <View style={styles.paletteListCard}>
          {themePresets &&
            Object.values(themePresets).map((preset, idx, arr) => {
              const active = themePreset === preset.id;
              const modeColors = isDark ? preset.dark : preset.light;
              const isLast = idx === arr.length - 1;

              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.paletteRow, !isLast && styles.paletteRowDivider]}
                  onPress={() => {
                    triggerHaptic("selection");
                    setThemePreset(preset.id);
                  }}
                  activeOpacity={0.75}
                >
                  {/* Dual-tone Swatch */}
                  <View style={styles.dualSwatchWrap}>
                    <View
                      style={[
                        styles.dualSwatchMain,
                        { backgroundColor: modeColors?.primary || preset.swatch },
                      ]}
                    />
                    <View
                      style={[
                        styles.dualSwatchRim,
                        { backgroundColor: modeColors?.auraRim || preset.swatch },
                      ]}
                    />
                  </View>

                  <View style={styles.paletteTextCol}>
                    <Text style={styles.paletteName}>{preset.label}</Text>
                    <Text style={styles.paletteSub}>
                      {modeColors?.primary} • Ambient studio glow
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      active && { borderColor: primary, backgroundColor: primary },
                    ]}
                  >
                    {active && <Ionicons name="checkmark" size={13} color={onPrimary} />}
                  </View>
                </TouchableOpacity>
              );
            })}
        </View>
      </ScrollView>
    </View>
  );
}

function getStyles(theme, isDark) {
  const bg = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = theme?.surface || (isDark ? "#151421" : "#FFFFFF");
  const surfaceStrong = theme?.surfaceStrong || (isDark ? "#1D1B2B" : "#F1EEF8");
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const muted = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const border = theme?.hairline || (isDark ? "rgba(255,255,255,0.08)" : "#EAE6F3");

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingBottom: 12,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: isDark ? "rgba(21, 20, 33, 0.78)" : "rgba(255, 255, 255, 0.9)",
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      fontFamily: FF.display,
      fontSize: 22,
      color: ink,
      letterSpacing: 0.2,
    },
    headerSpacer: {
      width: 40,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingTop: 8,
    },

    // ── Live Preview Card ────────────────────────────────────
    previewCard: {
      backgroundColor: surface,
      borderRadius: 22,
      padding: 18,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 22,
      shadowColor: isDark ? "#000000" : primary,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.3 : 0.08,
      shadowRadius: 20,
      elevation: isDark ? 4 : 3,
    },
    previewTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    previewBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 9999,
    },
    previewBadgeText: {
      fontSize: 12,
      fontFamily: "DMSans_600SemiBold",
    },
    previewModeTag: {
      fontSize: 12,
      fontFamily: "DMSans_500Medium",
      color: muted,
    },
    previewTitle: {
      fontFamily: FF.display,
      fontSize: 20,
      color: ink,
      marginBottom: 4,
    },
    previewSub: {
      fontSize: 13,
      fontFamily: "DMSans_400Regular",
      color: muted,
      lineHeight: 19,
      marginBottom: 16,
    },
    previewActionRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    previewPrimaryBtn: {
      flex: 1,
      height: 44,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    previewPrimaryBtnText: {
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
    },
    previewSecondaryPill: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: surfaceStrong,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },

    // ── Display Mode ─────────────────────────────────────────
    sectionLabel: {
      fontSize: 10.5,
      fontFamily: "Oswald_600SemiBold",
      color: muted,
      letterSpacing: 1.4,
      marginBottom: 8,
      marginLeft: 4,
    },
    modeCard: {
      backgroundColor: surface,
      borderRadius: 18,
      padding: 6,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 22,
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
      paddingVertical: 10,
      borderRadius: 9,
      gap: 6,
    },
    themeTabActive: {
      backgroundColor: primary,
    },
    themeTabLabel: {
      fontSize: 13,
      fontFamily: "DMSans_500Medium",
      color: muted,
    },
    themeTabLabelActive: {
      color: onPrimary,
      fontFamily: "DMSans_600SemiBold",
    },

    // ── Palette List ─────────────────────────────────────────
    paletteListCard: {
      backgroundColor: surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: border,
      overflow: "hidden",
    },
    paletteRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 14,
      paddingHorizontal: 15,
    },
    paletteRowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    dualSwatchWrap: {
      width: 38,
      height: 38,
      borderRadius: 19,
      overflow: "hidden",
      flexDirection: "row",
      marginRight: 14,
      borderWidth: 1.5,
      borderColor: border,
    },
    dualSwatchMain: {
      flex: 2,
      height: "100%",
    },
    dualSwatchRim: {
      flex: 1,
      height: "100%",
    },
    paletteTextCol: {
      flex: 1,
    },
    paletteName: {
      fontSize: 15,
      fontFamily: "DMSans_600SemiBold",
      color: ink,
      marginBottom: 2,
    },
    paletteSub: {
      fontSize: 12,
      fontFamily: "DMSans_400Regular",
      color: muted,
    },
    radioOuter: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
