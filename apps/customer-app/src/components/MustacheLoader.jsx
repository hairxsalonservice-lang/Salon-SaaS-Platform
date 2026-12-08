import React, { memo } from "react";
import { View, Text, StyleSheet } from "react-native";
import LottieView from "lottie-react-native";
import { useTheme } from "../context/ThemeContext";

const MUSTACHE_ANIMATION = require("../../assets/animations/mustache.json");

function MustacheLoader({
  visible = true,
  label = "Finding available slots…",
  size = 150,
  fullScreen = true,
}) {
  const { theme, isDark } = useTheme();
  if (!visible) return null;

  const backdropColor = isDark
    ? "rgba(12, 11, 19, 0.90)"
    : "rgba(248, 247, 251, 0.92)";
  const textColor = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const subColor = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");

  return (
    <View
      style={[
        fullScreen ? styles.fullScreen : styles.inline,
        fullScreen && { backgroundColor: backdropColor },
      ]}
      pointerEvents={fullScreen ? "auto" : "none"}
    >
      <LottieView
        source={MUSTACHE_ANIMATION}
        autoPlay
        loop
        speed={1.25}
        style={{ width: size, height: size }}
      />
      {label ? (
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      ) : null}
      {fullScreen ? (
        <Text style={[styles.subLabel, { color: subColor }]}>
          Just a moment
        </Text>
      ) : null}
    </View>
  );
}

export default memo(MustacheLoader);

const styles = StyleSheet.create({
  fullScreen: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 60,
    elevation: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  inline: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
  },
  label: {
    marginTop: 4,
    fontSize: 15,
    fontFamily: "DMSans_600SemiBold",
    letterSpacing: -0.1,
    textAlign: "center",
  },
  subLabel: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
  },
});
