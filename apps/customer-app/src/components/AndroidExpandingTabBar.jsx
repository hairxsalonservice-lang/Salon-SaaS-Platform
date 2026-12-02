// src/components/AndroidExpandingTabBar.jsx
import React, { useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { triggerHaptic } from "../theme/appleMotion";
import { C } from "../theme";

const isIOS = Platform.OS === "ios";
const TAB_SPRING = { damping: 20, stiffness: 260, mass: 0.7 };

function AnimatedTabItem({ tab, isSelected, tabActiveColor, inactiveColor, androidActiveBg, onSelectTab }) {
  const activeProgress = useSharedValue(isSelected ? 1 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    activeProgress.value = withSpring(isSelected ? 1 : 0, TAB_SPRING);
  }, [isSelected, activeProgress]);

  const iconWrapStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: pressScale.value * (1 + activeProgress.value * 0.07) },
    ],
  }));

  const pillStyle = useAnimatedStyle(() => ({
    opacity: withTiming(isSelected ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    }),
    transform: [{ scaleX: 0.85 + activeProgress.value * 0.15 }],
  }));

  const iconColor = isSelected ? tabActiveColor : inactiveColor;
  const handlePressIn = () => {
    pressScale.value = withTiming(0.92, { duration: 90, easing: Easing.out(Easing.quad) });
  };
  const handlePressOut = () => {
    pressScale.value = withSpring(1, { damping: 16, stiffness: 300 });
  };

  const handlePress = () => {
    if (!isSelected) {
      triggerHaptic("selection");
    }
    onSelectTab(tab.id);
  };

  if (isIOS) {
    return (
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={styles.iosTabItem}
      >
        <Animated.View style={iconWrapStyle}>
          <Ionicons
            name={isSelected ? (tab.iconActive || tab.icon) : (tab.iconInactive || tab.icon)}
            size={22}
            color={iconColor}
          />
        </Animated.View>
        <Text
          style={[
            styles.iosTabLabel,
            { color: iconColor, fontFamily: isSelected ? "DMSans_600SemiBold" : "DMSans_400Regular" },
          ]}
        >
          {tab.label}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      android_ripple={{ color: "rgba(255,96,130,0.12)", borderless: true }}
      style={styles.androidTabItem}
    >
      <View style={styles.androidIndicator}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.androidIndicatorPill,
            { backgroundColor: androidActiveBg },
            pillStyle,
          ]}
        />
        <Animated.View style={iconWrapStyle}>
          <Ionicons
            name={isSelected ? (tab.iconActive || tab.icon) : (tab.iconInactive || tab.icon)}
            size={22}
            color={iconColor}
          />
        </Animated.View>
      </View>
      <Text
        style={[
          styles.androidTabLabel,
          {
            color: iconColor,
            fontFamily: isSelected ? "DMSans_600SemiBold" : "DMSans_400Regular",
          },
        ]}
      >
        {tab.label}
      </Text>
    </Pressable>
  );
}

export default function AndroidExpandingTabBar({ tabs, currentTab, onSelectTab }) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, isIOS ? 10 : 8);

  const tabActiveColor = theme.tabActive || C.main;
  const inactiveColor = isDark ? "#9E9AA4" : "#5A5A6E";
  const borderColor = isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)";

  if (isIOS) {
    return (
      <View
        style={[
          styles.iosBarContainer,
          { backgroundColor: isDark ? "rgba(12, 12, 14, 0.88)" : "rgba(255, 255, 255, 0.92)" },
        ]}
      >
        <BlurView
          intensity={65}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.iosInner, { paddingBottom: bottomInset }]}>
          <View style={[styles.topBorder, { backgroundColor: borderColor }]} />
          <View style={styles.tabsRow}>
            {tabs.map((tab) => (
              <AnimatedTabItem
                key={tab.id}
                tab={tab}
                isSelected={currentTab === tab.id}
                tabActiveColor={tabActiveColor}
                inactiveColor={inactiveColor}
                onSelectTab={onSelectTab}
              />
            ))}
          </View>
        </View>
      </View>
    );
  }

  const androidBg = isDark ? C.surface : C.bg;
  const androidActiveBg = isDark ? "rgba(255,96,130,0.12)" : "rgba(255,96,130,0.10)";

  return (
    <View style={[styles.androidBarContainer, { backgroundColor: androidBg, paddingBottom: bottomInset, borderTopColor: borderColor }]}>
      <View style={styles.androidTabsRow}>
        {tabs.map((tab) => (
          <AnimatedTabItem
            key={tab.id}
            tab={tab}
            isSelected={currentTab === tab.id}
            tabActiveColor={tabActiveColor}
            inactiveColor={inactiveColor}
            androidActiveBg={androidActiveBg}
            onSelectTab={onSelectTab}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // ── iOS styles ─────────────────────────────────
  iosBarContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    overflow: "hidden",
  },
  iosInner: {
    paddingTop: 6,
  },
  topBorder: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 4,
  },
  iosTabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    minHeight: 48,
  },
  iosTabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
    marginTop: 2,
  },

  // ── Android Material You styles ────────────────
  androidBarContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    elevation: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  androidTabsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  androidTabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  androidIndicator: {
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
    overflow: "hidden",
  },
  androidIndicatorPill: {
    borderRadius: 14,
  },
  androidTabLabel: {
    fontSize: 11,
    letterSpacing: 0.3,
    marginTop: 2,
  },
});
