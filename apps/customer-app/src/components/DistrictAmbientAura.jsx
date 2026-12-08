// src/components/DistrictAmbientAura.jsx
import React, { memo } from "react";
import { View, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Stop, Rect, Path } from "react-native-svg";
import { useTheme } from "../context/ThemeContext";

/**
 * Smooth District-style overhead studio lighting:
 * 1) Multi-stop vertical atmospheric wash
 * 2) Diagonal key-light LinearGradient sweep
 * 3) Wide overhead RadialGradient spotlight with cubic-eased stops
 * 4) Bottom canvas melt so the aura blends seamlessly into the screen background
 */
function DistrictAmbientAura({ isDark = false, height = 520, variant = "home" }) {
  const { theme } = useTheme();
  const canvasHex = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const canvasTransparent = isDark ? "rgba(12, 11, 19, 0)" : "rgba(248, 247, 251, 0)";

  const linearColors =
    theme?.auraLinear ||
    (isDark
      ? ["#3B1F7A", "#2A165C", "#1B103D", "#120E22", "#0E0C18", canvasHex]
      : ["#D4BEFF", "#E2D2FF", "#EFE7FE", "#F5F2FB", "#F7F6FA", canvasHex]);

  const keyLightColors =
    theme?.auraKeyLight ||
    (isDark
      ? ["rgba(148, 102, 255, 0.34)", "rgba(196, 86, 172, 0.12)", canvasTransparent]
      : ["rgba(132, 84, 255, 0.22)", "rgba(235, 130, 195, 0.09)", canvasTransparent]);

  const primaryGlow = theme?.auraGlow || (isDark ? "#9274FF" : "#AE87FF");
  const secondaryGlow = theme?.auraRim || (isDark ? "#D464B8" : "#F4A6D2");
  const waveStroke = isDark ? "rgba(198, 182, 255, 0.06)" : "rgba(110, 74, 210, 0.055)";

  return (
    <View style={[styles.wrap, { height }]} pointerEvents="none">
      {/* 1. Multi-stop vertical base wash */}
      <LinearGradient
        colors={linearColors}
        locations={[0, 0.18, 0.38, 0.6, 0.8, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* 2. Soft diagonal key-light beam */}
      <LinearGradient
        colors={keyLightColors}
        locations={[0, 0.48, 1]}
        start={{ x: 0.08, y: 0 }}
        end={{ x: 0.88, y: 0.72 }}
        style={StyleSheet.absoluteFill}
      />

      {/* 3. Wide overhead stage spotlight + warm rim accent */}
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 520"
        preserveAspectRatio="xMidYMin slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient
            id={`auraStage_${variant}`}
            cx="175"
            cy="40"
            r="330"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor={primaryGlow} stopOpacity={isDark ? "0.44" : "0.36"} />
            <Stop offset="20%" stopColor={primaryGlow} stopOpacity={isDark ? "0.30" : "0.24"} />
            <Stop offset="42%" stopColor={primaryGlow} stopOpacity={isDark ? "0.17" : "0.14"} />
            <Stop offset="62%" stopColor={primaryGlow} stopOpacity={isDark ? "0.085" : "0.07"} />
            <Stop offset="82%" stopColor={primaryGlow} stopOpacity={isDark ? "0.03" : "0.025"} />
            <Stop offset="100%" stopColor={primaryGlow} stopOpacity="0" />
          </RadialGradient>

          <RadialGradient
            id={`auraRim_${variant}`}
            cx="365"
            cy="50"
            r="255"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor={secondaryGlow} stopOpacity={isDark ? "0.24" : "0.26"} />
            <Stop offset="34%" stopColor={secondaryGlow} stopOpacity={isDark ? "0.11" : "0.13"} />
            <Stop offset="66%" stopColor={secondaryGlow} stopOpacity={isDark ? "0.04" : "0.045"} />
            <Stop offset="100%" stopColor={secondaryGlow} stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="400" height="520" fill={`url(#auraStage_${variant})`} />
        <Rect x="0" y="0" width="400" height="520" fill={`url(#auraRim_${variant})`} />

        {/* Subtle flowing silk hair-wave lines */}
        <Path
          d="M -25 128 C 75 66, 175 172, 285 106 C 345 70, 385 100, 425 135"
          stroke={waveStroke}
          strokeWidth="1.1"
          fill="none"
        />
        <Path
          d="M -20 154 C 82 96, 180 196, 290 130 C 348 96, 388 122, 425 158"
          stroke={waveStroke}
          strokeWidth="0.8"
          fill="none"
        />
      </Svg>

      {/* 4. Bottom seamless fade into screen canvas */}
      <LinearGradient
        colors={[canvasTransparent, canvasHex]}
        locations={[0, 1]}
        style={styles.bottomMelt}
      />
    </View>
  );
}

export default memo(DistrictAmbientAura);

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    overflow: "hidden",
  },
  bottomMelt: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "36%",
  },
});
