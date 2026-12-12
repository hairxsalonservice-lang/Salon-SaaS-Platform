// src/screen/OnboardingScreen.jsx
import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  FlatList,
  TouchableOpacity,
  Animated,
  StatusBar,
  Platform,
  Easing,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { storage } from "../services/storage";
import { FF } from "../theme";
import { useTheme } from "../context/ThemeContext";
import DistrictAmbientAura from "../components/DistrictAmbientAura";

const { width, height } = Dimensions.get("window");

const ONBOARDING_KEY = "@salon_app_has_onboarded";

const getSlides = (isDark) => [
  {
    id: "1",
    badge: "EXCLUSIVE SANCTUARY",
    title: "Discover Premium\nSalons & Spas",
    subtitle:
      "Explore top-rated luxury studios, handpicked beauty specialists & relaxing spa sanctuaries near you.",
    icon: "sparkles",
    accentHex: isDark ? "#7C5CFF" : "#5E35B1",
    secondaryHex: isDark ? "#D464B8" : "#C048A0",
    tertiaryHex: isDark ? "#F5C451" : "#E09F1F",
    decorIcon: "diamond-outline",
  },
  {
    id: "2",
    badge: "SEAMLESS BOOKING",
    title: "Reserve Slots &\nStylists Effortlessly",
    subtitle:
      "Select your preferred specialist, pick custom time slots, and confirm your appointment in seconds.",
    icon: "calendar",
    accentHex: isDark ? "#957BFF" : "#6E42FF",
    secondaryHex: isDark ? "#64B5F6" : "#3B82F6",
    tertiaryHex: isDark ? "#D464B8" : "#C048A0",
    decorIcon: "time-outline",
  },
  {
    id: "3",
    badge: "VIP PRIVILEGES",
    title: "Track Visits &\nUnlock Royal Perks",
    subtitle:
      "Get live appointment tracking, enjoy exclusive member rewards, and rebook your favorites with one tap.",
    icon: "trophy",
    accentHex: isDark ? "#F5C451" : "#D98E04",
    secondaryHex: isDark ? "#7C5CFF" : "#5E35B1",
    tertiaryHex: isDark ? "#D464B8" : "#C048A0",
    decorIcon: "gift-outline",
  },
];

export default function OnboardingScreen({ onFinish, navigate }) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const slides = React.useMemo(() => getSlides(isDark), [isDark]);
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const mutedColor = theme?.muted || (isDark ? "#9D99AD" : "#6D687A");
  const mutedSoftColor = theme?.mutedSoft || (isDark ? "#635E75" : "#9B96A8");
  const hairlineStrongColor = theme?.hairlineStrong || (isDark ? "rgba(255, 255, 255, 0.15)" : "#D8D1E8");
  const onPrimaryColor = theme?.onPrimary || "#FFFFFF";
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const topInset = Math.max(insets.top, isAndroid ? (StatusBar.currentHeight || 24) : 12) + 8;
  const bottomInset = isAndroid ? Math.max(insets.bottom, 36) + 16 : Math.max(insets.bottom, 20) + 12;
  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef(null);

  // ── Staggered entrance animations ──────────────────────────
  const headerAnim = useRef(new Animated.Value(0)).current;
  const cardAnim = useRef(new Animated.Value(0)).current;
  const textAnim = useRef(new Animated.Value(0)).current;
  const footerAnim = useRef(new Animated.Value(0)).current;

  // ── Continuous ambient loops ───────────────────────────────
  const orbFloat1 = useRef(new Animated.Value(0)).current;
  const orbFloat2 = useRef(new Animated.Value(0)).current;
  const iconPulse = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;

  // ── Micro-interactions ────────────────────────────────────
  const buttonScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Staggered entrance sequence — each element cascades in
    Animated.stagger(120, [
      Animated.spring(headerAnim, {
        toValue: 1,
        tension: 60,
        friction: 12,
        useNativeDriver: true,
      }),
      Animated.spring(cardAnim, {
        toValue: 1,
        tension: 50,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.spring(textAnim, {
        toValue: 1,
        tension: 55,
        friction: 11,
        useNativeDriver: true,
      }),
      Animated.spring(footerAnim, {
        toValue: 1,
        tension: 60,
        friction: 12,
        useNativeDriver: true,
      }),
    ]).start();

    // Orb 1: slow dreamy float (Y + slight rotation feel via X)
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbFloat1, {
          toValue: 1,
          duration: 3500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbFloat1, {
          toValue: 0,
          duration: 3500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Orb 2: offset phase for organic feel
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbFloat2, {
          toValue: 1,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(orbFloat2, {
          toValue: 0,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Icon ring breathing pulse
    Animated.loop(
      Animated.sequence([
        Animated.timing(iconPulse, {
          toValue: 1,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(iconPulse, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Shimmer sweep on CTA button — continuous subtle highlight
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // ── Button press micro-interaction ─────────────────────────
  const handlePressIn = useCallback(() => {
    Animated.parallel([
      Animated.spring(buttonScale, {
        toValue: 0.94,
        speed: 50,
        bounciness: 0,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handlePressOut = useCallback(() => {
    Animated.spring(buttonScale, {
      toValue: 1,
      speed: 18,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  }, []);

  const handleNext = async () => {
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    } else {
      await completeOnboarding();
    }
  };

  const completeOnboarding = async () => {
    try {
      await storage.setItem(ONBOARDING_KEY, "true");
    } catch (e) {
      console.log("Could not save onboarding state:", e);
    }
    if (onFinish) {
      onFinish();
    } else if (navigate) {
      navigate("Login", { hideBack: true });
    }
  };

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems && viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index || 0);
    }
  }).current;

  // ── Slide Renderer ────────────────────────────────────────
  const renderSlide = ({ item, index }) => {
    const inputRange = [(index - 1) * width, index * width, (index + 1) * width];

    // Card: scale + vertical float + subtle tilt
    const cardScale = scrollX.interpolate({
      inputRange,
      outputRange: [0.82, 1, 0.82],
      extrapolate: "clamp",
    });

    const cardOpacity = scrollX.interpolate({
      inputRange,
      outputRange: [0, 1, 0],
      extrapolate: "clamp",
    });

    const cardTranslateY = scrollX.interpolate({
      inputRange,
      outputRange: [40, 0, 40],
      extrapolate: "clamp",
    });

    const cardRotate = scrollX.interpolate({
      inputRange,
      outputRange: ["4deg", "0deg", "-4deg"],
      extrapolate: "clamp",
    });

    // Text: parallax counter-slide (text drifts opposite to scroll for depth)
    const textTranslateX = scrollX.interpolate({
      inputRange,
      outputRange: [60, 0, -60],
      extrapolate: "clamp",
    });

    const textOpacity = scrollX.interpolate({
      inputRange,
      outputRange: [0, 1, 0],
      extrapolate: "clamp",
    });

    const textTranslateY = scrollX.interpolate({
      inputRange,
      outputRange: [20, 0, 20],
      extrapolate: "clamp",
    });

    // Subtitle lags slightly behind title for staggered depth
    const subtitleTranslateX = scrollX.interpolate({
      inputRange,
      outputRange: [90, 0, -90],
      extrapolate: "clamp",
    });

    // Badge parallax (drifts with card but delayed)
    const badgeTranslateY = scrollX.interpolate({
      inputRange,
      outputRange: [14, 0, 14],
      extrapolate: "clamp",
    });

    const badgeScale = scrollX.interpolate({
      inputRange,
      outputRange: [0.8, 1, 0.8],
      extrapolate: "clamp",
    });

    // ── Ambient orb transforms ───────────────────────────────
    const orb1Y = orbFloat1.interpolate({
      inputRange: [0, 1],
      outputRange: [-8, 8],
    });
    const orb1X = orbFloat1.interpolate({
      inputRange: [0, 1],
      outputRange: [5, -5],
    });
    const orb1Scale = orbFloat1.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [1, 1.08, 1],
    });

    const orb2Y = orbFloat2.interpolate({
      inputRange: [0, 1],
      outputRange: [6, -6],
    });
    const orb2X = orbFloat2.interpolate({
      inputRange: [0, 1],
      outputRange: [-4, 4],
    });
    const orb2Scale = orbFloat2.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [1, 1.12, 1],
    });

    // Third orb — cross-phase for richness
    const orb3Y = orbFloat1.interpolate({
      inputRange: [0, 1],
      outputRange: [4, -4],
    });
    const orb3X = orbFloat2.interpolate({
      inputRange: [0, 1],
      outputRange: [3, -3],
    });

    // Icon pulse: gentle scale breathing
    const iconScale = iconPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.06],
    });

    // Icon ring outer pulse
    const ringScale = iconPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.04],
    });

    const ringOpacity = iconPulse.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0.6, 1, 0.6],
    });

    return (
      <View style={[styles.slideContainer, { width }]}>
        {/* ── Graphic Card ──────────────────────────────────── */}
        <Animated.View
          style={[
            styles.graphicCard,
            {
              transform: [{ scale: cardScale }, { translateY: cardTranslateY }, { rotate: cardRotate }],
              opacity: cardOpacity,
            },
          ]}
        >
          {/* Floating pastel orbs with scale breathing */}
          <Animated.View
            style={[
              styles.decorOrb,
              styles.decorOrbLarge,
              {
                backgroundColor: item.accentHex + "26",
                transform: [
                  { translateY: orb1Y },
                  { translateX: orb1X },
                  { scale: orb1Scale },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.decorOrb,
              styles.decorOrbMed,
              {
                backgroundColor: item.secondaryHex + "26",
                transform: [
                  { translateY: orb2Y },
                  { translateX: orb2X },
                  { scale: orb2Scale },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.decorOrb,
              styles.decorOrbTiny,
              {
                backgroundColor: item.tertiaryHex + "28",
                transform: [
                  { translateY: orb3Y },
                  { translateX: orb3X },
                ],
              },
            ]}
          />

          {/* Pulsing accent ring behind icon */}
          <Animated.View
            style={[
              styles.iconAccentRing,
              {
                borderColor: item.accentHex + "55",
                transform: [{ scale: ringScale }],
                opacity: ringOpacity,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.iconInnerCircle,
                {
                  backgroundColor: item.accentHex + "1F",
                  transform: [{ scale: iconScale }],
                },
              ]}
            >
              <Ionicons name={item.icon} size={46} color={item.accentHex} />
            </Animated.View>
          </Animated.View>

          {/* Floating decor badge with orbit float */}
          <Animated.View
            style={[
              styles.floatingDecorBadge,
              {
                backgroundColor: item.secondaryHex + "1F",
                borderColor: item.secondaryHex + "45",
                transform: [
                  {
                    translateY: orbFloat2.interpolate({
                      inputRange: [0, 1],
                      outputRange: [4, -4],
                    }),
                  },
                  {
                    translateX: orbFloat1.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-2, 2],
                    }),
                  },
                ],
              },
            ]}
          >
            <Ionicons name={item.decorIcon} size={15} color={item.secondaryHex} />
          </Animated.View>

          {/* Second floating decor — bottom-left corner */}
          <Animated.View
            style={[
              styles.floatingDecorBadge2,
              {
                backgroundColor: item.tertiaryHex + "1F",
                borderColor: item.tertiaryHex + "45",
                transform: [
                  {
                    translateY: orbFloat1.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-3, 3],
                    }),
                  },
                ],
              },
            ]}
          >
            <Ionicons name="star-outline" size={12} color={item.tertiaryHex} />
          </Animated.View>

          {/* Badge pill with bounce entrance */}
          <Animated.View
            style={[
              styles.badgePill,
              {
                backgroundColor: item.accentHex + "1A",
                borderColor: item.accentHex + "40",
                transform: [{ translateY: badgeTranslateY }, { scale: badgeScale }],
              },
            ]}
          >
            <Ionicons name="sparkles" size={10} color={item.accentHex} style={{ marginRight: 5 }} />
            <Text style={[styles.badgeText, { color: inkColor }]}>{item.badge}</Text>
          </Animated.View>
        </Animated.View>

        {/* ── Text Content with parallax depth ──────────────── */}
        <View style={styles.textContainer}>
          <Animated.Text
            style={[
              styles.titleText,
              {
                opacity: textOpacity,
                transform: [{ translateX: textTranslateX }, { translateY: textTranslateY }],
              },
            ]}
          >
            {item.title}
          </Animated.Text>
          <Animated.Text
            style={[
              styles.subtitleText,
              {
                opacity: textOpacity,
                transform: [{ translateX: subtitleTranslateX }, { translateY: textTranslateY }],
              },
            ]}
          >
            {item.subtitle}
          </Animated.Text>
        </View>
      </View>
    );
  };

  // ── CTA shimmer overlay position ──────────────────────────
  const shimmerTranslateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });

  return (
    <View style={styles.container}>
      <DistrictAmbientAura isDark={isDark} height={460} variant="onboarding" />
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor="transparent" translucent />

      {/* ── Top Bar ──────────────────────────────────────────── */}
      <Animated.View
        style={[
          styles.header,
          {
            paddingTop: topInset,
            opacity: headerAnim,
            transform: [
              {
                translateY: headerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-20, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.brandBadge}>
          <Ionicons name="sparkles" size={13} color={primary} />
          <Text style={styles.brandBadgeText}>HAIRX</Text>
        </View>

        {currentIndex < slides.length - 1 && (
          <TouchableOpacity
            onPress={completeOnboarding}
            style={styles.skipButton}
            activeOpacity={0.75}
          >
            <Text style={styles.skipText}>Skip</Text>
            <Ionicons name="chevron-forward" size={14} color={primary} />
          </TouchableOpacity>
        )}
      </Animated.View>

      {/* ── Carousel (staggered entrance: scale up) ──────── */}
      <Animated.View
        style={[
          styles.carouselWrapper,
          {
            opacity: cardAnim,
            transform: [
              {
                scale: cardAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1],
                }),
              },
            ],
          },
        ]}
      >
        <FlatList
          ref={flatListRef}
          data={slides}
          renderItem={renderSlide}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          decelerationRate="fast"
          scrollEventThrottle={16}
          keyExtractor={(item) => item.id}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: scrollX } } }],
            { useNativeDriver: false }
          )}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        />
      </Animated.View>

      {/* ── Footer (staggered entrance: slide up + fade) ──── */}
      <Animated.View
        style={[
          styles.footer,
          {
            paddingBottom: bottomInset,
            opacity: footerAnim,
            transform: [
              {
                translateY: footerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [40, 0],
                }),
              },
            ],
          },
        ]}
      >
        {/* Animated expanding pagination dots */}
        <View style={styles.paginationRow}>
          {slides.map((slide, i) => {
            const inputRange = [(i - 1) * width, i * width, (i + 1) * width];

            const dotWidth = scrollX.interpolate({
              inputRange,
              outputRange: [8, 32, 8],
              extrapolate: "clamp",
            });

            const dotOpacity = scrollX.interpolate({
              inputRange,
              outputRange: [0.35, 1, 0.35],
              extrapolate: "clamp",
            });

            const dotHeight = scrollX.interpolate({
              inputRange,
              outputRange: [6, 6, 6],
              extrapolate: "clamp",
            });

            const backgroundColor = scrollX.interpolate({
              inputRange,
              outputRange: [hairlineStrongColor, primary, hairlineStrongColor],
              extrapolate: "clamp",
            });

            return (
              <Animated.View
                key={i}
                style={[
                  styles.dot,
                  {
                    width: dotWidth,
                    height: dotHeight,
                    opacity: dotOpacity,
                    backgroundColor,
                  },
                ]}
              />
            );
          })}
        </View>

        {/* CTA button with shimmer sweep + scale micro-interaction */}
        <Animated.View style={{ width: "100%", transform: [{ scale: buttonScale }] }}>
          <TouchableOpacity
            style={styles.ctaButton}
            onPress={handleNext}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            activeOpacity={0.92}
          >
            {/* Shimmer sweep overlay */}
            <Animated.View
              style={[
                styles.shimmerOverlay,
                {
                  transform: [{ translateX: shimmerTranslateX }],
                },
              ]}
            />

            <Text style={styles.ctaButtonText}>
              {currentIndex === slides.length - 1 ? "Get Started" : "Continue"}
            </Text>
            <View style={styles.ctaArrowCircle}>
              <Ionicons
                name={currentIndex === slides.length - 1 ? "checkmark" : "arrow-forward"}
                size={17}
                color={onPrimaryColor}
              />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* Terms hint on last slide */}
        {currentIndex === slides.length - 1 && (
          <TouchableOpacity onPress={() => navigate && navigate("Legal")} activeOpacity={0.7}>
            <Text style={[styles.termsHint, { color: mutedSoftColor }]}>
              By continuing you agree to our{" "}
              <Text style={{ textDecorationLine: "underline" }}>Terms & Privacy Policy</Text>
            </Text>
          </TouchableOpacity>
        )}
      </Animated.View>
    </View>
  );
}

function getStyles(theme, isDark) {
  const bg = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = theme?.surface || (isDark ? "#151421" : "#FFFFFF");
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#14111D");
  const body = theme?.body || (isDark ? "#D8D4E6" : "#3C374B");
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const onPrimary = theme?.onPrimary || "#FFFFFF";
  const border = theme?.hairline || (isDark ? "rgba(255,255,255,0.08)" : "#EAE6F3");

  return StyleSheet.create({
    // ── Root ──────────────────────────────────────────────────
    container: {
      flex: 1,
      backgroundColor: bg,
    },

    // ── Header ────────────────────────────────────────────────
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 24,
      paddingBottom: 8,
    },
    brandBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9999,
      backgroundColor: isDark ? "rgba(21, 20, 33, 0.72)" : "rgba(255, 255, 255, 0.85)",
      borderWidth: 1,
      borderColor: border,
    },
    brandBadgeText: {
      fontSize: 12,
      fontFamily: "Oswald_600SemiBold",
      color: ink,
      letterSpacing: 1.8,
    },
    skipButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 9999,
      backgroundColor: isDark ? "rgba(21, 20, 33, 0.72)" : "rgba(255, 255, 255, 0.85)",
      borderWidth: 1,
      borderColor: border,
    },
    skipText: {
      fontSize: 13,
      fontFamily: "DMSans_500Medium",
      color: primary,
    },

    // ── Carousel Wrapper ──────────────────────────────────────
    carouselWrapper: {
      flex: 1,
    },

    // ── Slide ─────────────────────────────────────────────────
    slideContainer: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 28,
    },

    // ── Graphic Card ──────────────────────────────────────────
    graphicCard: {
      width: width - 56,
      height: height * 0.37,
      borderRadius: 24,
      backgroundColor: surface,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: border,
      overflow: "hidden",
      shadowColor: isDark ? "#000000" : primary,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: isDark ? 0.35 : 0.08,
      shadowRadius: 24,
      elevation: isDark ? 6 : 4,
    },

    // ── Decorative Floating Orbs ──────────────────────────────
    decorOrb: {
      position: "absolute",
      borderRadius: 9999,
    },
    decorOrbLarge: {
      width: 170,
      height: 170,
      top: -35,
      right: -45,
    },
    decorOrbMed: {
      width: 110,
      height: 110,
      bottom: -25,
      left: -30,
    },
    decorOrbTiny: {
      width: 60,
      height: 60,
      top: 20,
      left: 30,
    },

    // ── Icon Ring ─────────────────────────────────────────────
    iconAccentRing: {
      width: 112,
      height: 112,
      borderRadius: 56,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1.5,
      backgroundColor: "transparent",
    },
    iconInnerCircle: {
      width: 86,
      height: 86,
      borderRadius: 43,
      alignItems: "center",
      justifyContent: "center",
    },

    // ── Floating Decor Badges ─────────────────────────────────
    floatingDecorBadge: {
      position: "absolute",
      top: 18,
      right: 22,
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
    },
    floatingDecorBadge2: {
      position: "absolute",
      bottom: 18,
      left: 22,
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
    },

    // ── Badge Pill ────────────────────────────────────────────
    badgePill: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 18,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 9999,
      borderWidth: 1,
    },
    badgeText: {
      fontSize: 10,
      fontFamily: "Oswald_600SemiBold",
      color: ink,
      letterSpacing: 1.2,
    },

    // ── Text Content ──────────────────────────────────────────
    textContainer: {
      marginTop: 30,
      alignItems: "center",
      paddingHorizontal: 8,
      overflow: "hidden",
    },
    titleText: {
      fontFamily: FF.display,
      fontSize: 28,
      color: ink,
      textAlign: "center",
      lineHeight: 36,
      letterSpacing: 0.2,
    },
    subtitleText: {
      fontSize: 15,
      fontFamily: "DMSans_400Regular",
      color: body,
      textAlign: "center",
      lineHeight: 23,
      marginTop: 12,
    },

    // ── Footer ────────────────────────────────────────────────
    footer: {
      paddingHorizontal: 28,
      paddingBottom: Platform.OS === "ios" ? 36 : 28,
      alignItems: "center",
    },
    paginationRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      height: 16,
      marginBottom: 24,
    },
    dot: {
      borderRadius: 3,
      marginHorizontal: 4,
    },

    // ── CTA Button ────────────────────────────────────────────
    ctaButton: {
      width: "100%",
      height: 54,
      borderRadius: 16,
      backgroundColor: primary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      shadowColor: primary,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.35 : 0.25,
      shadowRadius: 16,
      elevation: 6,
    },
    shimmerOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      width: 80,
      height: "100%",
      backgroundColor: "rgba(255,255,255,0.16)",
      borderRadius: 16,
    },
    ctaButtonText: {
      fontSize: 15,
      fontFamily: "DMSans_600SemiBold",
      color: onPrimary,
      letterSpacing: 0.2,
    },
    ctaArrowCircle: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: "rgba(255, 255, 255, 0.22)",
      alignItems: "center",
      justifyContent: "center",
      marginLeft: 10,
    },

    // ── Terms Hint ────────────────────────────────────────────
    termsHint: {
      fontSize: 11,
      fontFamily: "DMSans_400Regular",
      textAlign: "center",
      marginTop: 14,
      letterSpacing: 0.1,
    },
  });
}