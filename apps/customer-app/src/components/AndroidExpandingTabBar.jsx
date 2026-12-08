// src/components/AndroidExpandingTabBar.jsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Animated as RNAnimated,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  Easing,
} from "react-native-reanimated";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { triggerHaptic } from "../theme/appleMotion";

const isIOS = Platform.OS === "ios";
const POINTER_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const ROW_PADDING_H = 8;

function AnimatedTabItem({ tab, isSelected, inactiveColor, onSelectTab }) {
  const pressScale = useSharedValue(1);
  const iconScale = useSharedValue(isSelected ? 1 : 0.95);
  const labelOpacity = useSharedValue(isSelected ? 1 : 0);

  useEffect(() => {
    if (isSelected) {
      labelOpacity.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
      iconScale.value = withSequence(
        withTiming(1.1, { duration: 130, easing: Easing.out(Easing.cubic) }),
        withSpring(1, { damping: 20, stiffness: 240, mass: 0.7 })
      );
    } else {
      labelOpacity.value = withTiming(0, { duration: 100 });
      iconScale.value = withTiming(0.95, { duration: 180, easing: Easing.out(Easing.cubic) });
    }
  }, [isSelected, iconScale, labelOpacity]);

  const itemScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const labelAnimStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
  }));

  const iconColor = isSelected ? "#FFFFFF" : inactiveColor;
  const handlePressIn = () => {
    pressScale.value = withTiming(0.9, { duration: 90, easing: Easing.out(Easing.quad) });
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

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      android_ripple={{ color: "rgba(124,92,255,0.16)", borderless: true, radius: 28 }}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: isSelected }}
      style={styles.tabItem}
    >
      <Animated.View style={[styles.tabPillInner, itemScaleStyle]}>
        <Animated.View style={iconAnimStyle}>
          <Ionicons
            name={isSelected ? (tab.iconActive || tab.icon) : (tab.iconInactive || tab.icon)}
            size={isSelected ? 19 : 21}
            color={iconColor}
          />
        </Animated.View>
        {isSelected ? (
          <Animated.Text style={[styles.activeLabel, labelAnimStyle]} numberOfLines={1}>
            {tab.label}
          </Animated.Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

export default function AndroidExpandingTabBar({ tabs, currentTab, onSelectTab, hideAnim = null }) {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(insets.bottom, isIOS ? 12 : 10) + 4;

  const tabActiveColor = theme.tabActive || (isDark ? "#7C5CFF" : "#5E35B1");
  const inactiveColor = isDark ? "#9E98B8" : "#6D6782";
  const dockBg = isDark ? "rgba(20, 18, 34, 0.94)" : "rgba(255, 255, 255, 0.96)";
  const borderColor = isDark ? "rgba(167, 139, 250, 0.24)" : "rgba(94, 53, 177, 0.12)";

  const [rowWidth, setRowWidth] = useState(0);
  const pointerX = useSharedValue(0);
  const pointerOpacity = useSharedValue(0);

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === currentTab));
  const tabCount = Math.max(1, tabs.length);
  const tabWidth = rowWidth > 0 ? (rowWidth - ROW_PADDING_H * 2) / tabCount : 0;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetX = ROW_PADDING_H + activeIndex * tabWidth;
    if (pointerOpacity.value === 0) {
      pointerX.value = targetX;
      pointerOpacity.value = 1;
    } else {
      pointerX.value = withTiming(targetX, {
        duration: 280,
        easing: POINTER_EASING,
      });
    }
  }, [activeIndex, tabWidth, pointerX, pointerOpacity]);

  const pointerStyle = useAnimatedStyle(() => ({
    opacity: pointerOpacity.value,
    transform: [{ translateX: pointerX.value }],
  }));

  const rollDistance = 96 + bottomOffset;
  const animatedContainerStyle = hideAnim
    ? {
        transform: [
          {
            translateY: hideAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, rollDistance],
            }),
          },
        ],
        opacity: hideAnim.interpolate({
          inputRange: [0, 0.88, 1],
          outputRange: [1, 1, 0],
        }),
      }
    : null;

  return (
    <RNAnimated.View
      style={[
        styles.floatingDock,
        {
          bottom: bottomOffset,
          backgroundColor: dockBg,
          borderColor,
          shadowColor: isDark ? "#000000" : "#5E35B1",
          shadowOpacity: isDark ? 0.44 : 0.14,
        },
        animatedContainerStyle,
      ]}
    >
      {isIOS ? (
        <BlurView
          intensity={65}
          tint={isDark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View
        style={styles.tabsRow}
        onLayout={(e) => {
          const w = e.nativeEvent?.layout?.width || 0;
          if (w > 0 && Math.abs(w - rowWidth) > 1) {
            setRowWidth(w);
          }
        }}
      >
        {/* Single deterministic sliding pointer pill */}
        {tabWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingPointer,
              {
                width: tabWidth,
                backgroundColor: tabActiveColor,
                shadowColor: tabActiveColor,
              },
              pointerStyle,
            ]}
          />
        ) : null}
        {tabs.map((tab) => (
          <AnimatedTabItem
            key={tab.id}
            tab={tab}
            isSelected={currentTab === tab.id}
            inactiveColor={inactiveColor}
            onSelectTab={onSelectTab}
          />
        ))}
      </View>
    </RNAnimated.View>
  );
}

const styles = StyleSheet.create({
  floatingDock: {
    position: "absolute",
    left: 20,
    right: 20,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    zIndex: 999,
    overflow: "hidden",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 10,
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: ROW_PADDING_H,
    position: "relative",
  },
  slidingPointer: {
    position: "absolute",
    left: 0,
    top: 2,
    height: 46,
    borderRadius: 23,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: 50,
    zIndex: 2,
  },
  tabPillInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  activeLabel: {
    color: "#FFFFFF",
    fontSize: 10,
    fontFamily: "DMSans_700Bold",
    letterSpacing: 0.1,
  },
});
