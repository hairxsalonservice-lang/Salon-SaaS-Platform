// src/components/FilterModal.jsx
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { triggerHaptic } from "../theme/appleMotion";
import AppleBottomSheet from "./AppleBottomSheet";
import { FF } from "../theme";

const RATING_OPTIONS = [
  { id: "all", label: "Any Rating", icon: null },
  { id: "4.0", label: "4.0+", icon: "star" },
  { id: "4.5", label: "4.5+ Top", icon: "star" },
  { id: "4.8", label: "4.8+ Premier", icon: "star" },
];

const PRICE_OPTIONS = [
  { id: "all", label: "All Prices" },
  { id: "budget", label: "₹ Under ₹500" },
  { id: "moderate", label: "₹₹ ₹500–₹1500" },
  { id: "luxury", label: "₹₹₹ ₹1500+" },
];

const SORT_OPTIONS = [
  { id: "recommended", label: "Recommended", icon: "sparkles-outline" },
  { id: "rating", label: "Highest Rated", icon: "star-outline" },
  { id: "price_low", label: "Price: Low to High", icon: "trending-up-outline" },
  { id: "price_high", label: "Price: High to Low", icon: "trending-down-outline" },
];

const SERVICE_OPTIONS = [
  { id: "all", label: "All Services", icon: "sparkles-outline" },
  { id: "hair", label: "Hair Care & Cut", icon: "cut-outline" },
  { id: "facial", label: "Facials & Skin", icon: "water-outline" },
  { id: "makeup", label: "Bridal & Makeup", icon: "rose-outline" },
];

export default function FilterModal({
  visible,
  filters = {},
  onApplyFilters,
  onClose,
}) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);

  const primaryColor = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const goldColor = theme?.gold || (isDark ? "#F5C451" : "#E09F1F");

  const [minRating, setMinRating] = useState(filters.minRating || "all");
  const [priceRange, setPriceRange] = useState(filters.priceRange || "all");
  const [sortBy, setSortBy] = useState(filters.sortBy || "recommended");
  const [serviceType, setServiceType] = useState(filters.serviceType || "all");

  useEffect(() => {
    if (visible) {
      setMinRating(filters.minRating || "all");
      setPriceRange(filters.priceRange || "all");
      setSortBy(filters.sortBy || "recommended");
      setServiceType(filters.serviceType || "all");
    }
  }, [visible, filters]);

  const activeCount = [
    minRating !== "all",
    priceRange !== "all",
    sortBy !== "recommended",
    serviceType !== "all",
  ].filter(Boolean).length;

  const handleReset = () => {
    triggerHaptic("selection");
    setMinRating("all");
    setPriceRange("all");
    setSortBy("recommended");
    setServiceType("all");
  };

  const handleApply = () => {
    triggerHaptic("impactLight");
    if (onApplyFilters) {
      onApplyFilters({
        minRating,
        priceRange,
        sortBy,
        serviceType,
      });
    }
    if (onClose) onClose();
  };

  return (
    <AppleBottomSheet visible={visible} onClose={onClose} height="82%">
      <View style={styles.sheetInner}>
        {/* Sheet Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>FILTER &amp; REFINE</Text>
            <Text style={styles.title}>Refine Search</Text>
          </View>

          {activeCount > 0 && (
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={handleReset}
              activeOpacity={0.75}
            >
              <Text style={styles.resetBtnText}>Reset ({activeCount})</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => {
              triggerHaptic("selection");
              onClose && onClose();
            }}
            activeOpacity={0.75}
          >
            <Ionicons name="close" size={19} color={inkColor} />
          </TouchableOpacity>
        </View>

        {/* Filter Options Content */}
        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Sort By */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SORT BY</Text>
            <View style={styles.chipGrid}>
              {SORT_OPTIONS.map((opt) => {
                const isSelected = sortBy === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.chip,
                      isSelected ? styles.chipSelected : styles.chipUnselected,
                    ]}
                    onPress={() => {
                      triggerHaptic("selection");
                      setSortBy(opt.id);
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={14}
                      color={isSelected ? onPrimary : primaryColor}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        isSelected ? styles.chipTextSelected : styles.chipTextUnselected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 2. Minimum Rating */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>MINIMUM RATING</Text>
            <View style={styles.chipGrid}>
              {RATING_OPTIONS.map((opt) => {
                const isSelected = minRating === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.chip,
                      isSelected ? styles.chipSelected : styles.chipUnselected,
                    ]}
                    onPress={() => {
                      triggerHaptic("selection");
                      setMinRating(opt.id);
                    }}
                    activeOpacity={0.8}
                  >
                    {opt.icon && (
                      <Ionicons
                        name={opt.icon}
                        size={13}
                        color={isSelected ? onPrimary : goldColor}
                        style={{ marginRight: 5 }}
                      />
                    )}
                    <Text
                      style={[
                        styles.chipText,
                        isSelected ? styles.chipTextSelected : styles.chipTextUnselected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 3. Price Range */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>PRICE RANGE</Text>
            <View style={styles.chipGrid}>
              {PRICE_OPTIONS.map((opt) => {
                const isSelected = priceRange === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.chip,
                      isSelected ? styles.chipSelected : styles.chipUnselected,
                    ]}
                    onPress={() => {
                      triggerHaptic("selection");
                      setPriceRange(opt.id);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected ? styles.chipTextSelected : styles.chipTextUnselected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 4. Services */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SERVICES &amp; SPECIALTY</Text>
            <View style={styles.chipGrid}>
              {SERVICE_OPTIONS.map((opt) => {
                const isSelected = serviceType === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.chip,
                      isSelected ? styles.chipSelected : styles.chipUnselected,
                    ]}
                    onPress={() => {
                      triggerHaptic("selection");
                      setServiceType(opt.id);
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={14}
                      color={isSelected ? onPrimary : primaryColor}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        isSelected ? styles.chipTextSelected : styles.chipTextUnselected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>

        {/* Bottom Apply Footer */}
        <View style={styles.footer}>
          {activeCount > 0 && (
            <TouchableOpacity
              style={styles.footerResetBtn}
              onPress={handleReset}
              activeOpacity={0.8}
            >
              <Text style={styles.footerResetText}>Clear</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.applyBtn}
            onPress={handleApply}
            activeOpacity={0.88}
          >
            <Ionicons name="checkmark-circle" size={19} color={onPrimary} style={{ marginRight: 7 }} />
            <Text style={styles.applyBtnText}>
              Apply Filters{activeCount > 0 ? ` (${activeCount})` : ""}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </AppleBottomSheet>
  );
}

function getStyles(theme, isDark) {
  const surface = theme?.surface || (isDark ? "#151421" : "#FFFFFF");
  const surfaceStrong = theme?.surfaceStrong || (isDark ? "#1D1B2B" : "#F1EEF8");
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const muted = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const border = theme?.hairline || (isDark ? "rgba(255,255,255,0.08)" : "#EAE6F3");
  const primaryColor = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";

  return StyleSheet.create({
    sheetInner: {
      flex: 1,
      backgroundColor: surface,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: Platform.OS === "ios" ? 28 : 18,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: border,
    },
    eyebrow: {
      fontSize: 10,
      fontFamily: "Oswald_600SemiBold",
      color: primaryColor,
      letterSpacing: 1.5,
      marginBottom: 2,
    },
    title: {
      fontSize: 24,
      fontFamily: FF.display,
      color: ink,
      letterSpacing: 0.2,
    },
    resetBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginRight: 10,
      backgroundColor: primaryColor + "18",
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: primaryColor + "33",
    },
    resetBtnText: {
      fontSize: 12,
      fontFamily: "DMSans_600SemiBold",
      color: primaryColor,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: surfaceStrong,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    scrollBody: {
      flex: 1,
    },
    scrollContent: {
      paddingVertical: 18,
      gap: 22,
    },
    section: {
      gap: 10,
    },
    sectionTitle: {
      fontSize: 10.5,
      fontFamily: "Oswald_600SemiBold",
      color: muted,
      letterSpacing: 1.3,
    },
    chipGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 14,
    },
    chipSelected: {
      backgroundColor: primaryColor,
      borderWidth: 1,
      borderColor: primaryColor,
      shadowColor: primaryColor,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.35 : 0.22,
      shadowRadius: 8,
      elevation: 3,
    },
    chipUnselected: {
      backgroundColor: surfaceStrong,
      borderWidth: 1,
      borderColor: border,
    },
    chipText: {
      fontSize: 13.5,
    },
    chipTextSelected: {
      color: onPrimary,
      fontFamily: "DMSans_600SemiBold",
    },
    chipTextUnselected: {
      color: ink,
      fontFamily: "DMSans_500Medium",
    },
    footer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: border,
    },
    footerResetBtn: {
      height: 50,
      paddingHorizontal: 20,
      borderRadius: 16,
      backgroundColor: surfaceStrong,
      borderWidth: 1,
      borderColor: border,
      alignItems: "center",
      justifyContent: "center",
    },
    footerResetText: {
      fontSize: 14,
      fontFamily: "DMSans_600SemiBold",
      color: ink,
    },
    applyBtn: {
      flex: 1,
      backgroundColor: primaryColor,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      height: 50,
      borderRadius: 16,
      shadowColor: primaryColor,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.35 : 0.25,
      shadowRadius: 12,
      elevation: 4,
    },
    applyBtnText: {
      color: onPrimary,
      fontSize: 15,
      fontFamily: "DMSans_600SemiBold",
      letterSpacing: 0.2,
    },
  });
}
