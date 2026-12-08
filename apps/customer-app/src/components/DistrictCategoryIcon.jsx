// src/components/DistrictCategoryIcon.jsx
import React, { memo, useEffect } from "react";
import Svg, { Defs, LinearGradient, Stop, Path, Circle } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  withSpring,
  Easing,
} from "react-native-reanimated";
import { CombSvg, MirrorSvg, ScissorsSvg } from "./SalonSvgAssets";

const STAGGER_MS = {
  haircut: 0,
  facial: 70,
  makeup: 140,
  massage: 210,
  nails: 280,
};

/**
 * Crisp HD 32x32 dual-tone vector icons for the 5 Home beauty categories,
 * with staggered entrance and subtle ambient Reanimated motion.
 */
function DistrictCategoryIcon({ id, primary = "#7C5CFF", accent = "#F5C451", size = 28 }) {
  const entranceScale = useSharedValue(0.85);
  const entranceOpacity = useSharedValue(0);
  const floatY = useSharedValue(0);
  const tiltDeg = useSharedValue(0);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    const delay = STAGGER_MS[id] ?? 0;
    const easeIO = Easing.inOut(Easing.sin);

    entranceOpacity.value = withDelay(
      delay,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })
    );
    entranceScale.value = withDelay(
      delay,
      withSpring(1, { damping: 16, stiffness: 220, mass: 0.7 })
    );

    if (id === "haircut" || id === "makeup") {
      const angle = id === "haircut" ? 4 : 3;
      tiltDeg.value = withDelay(
        delay + 200,
        withRepeat(
          withSequence(
            withTiming(angle, { duration: 1300, easing: easeIO }),
            withTiming(-angle, { duration: 1300, easing: easeIO })
          ),
          -1,
          true
        )
      );
    } else if (id === "massage") {
      floatY.value = withDelay(
        delay + 200,
        withRepeat(
          withSequence(
            withTiming(-2, { duration: 1400, easing: easeIO }),
            withTiming(1.5, { duration: 1400, easing: easeIO })
          ),
          -1,
          true
        )
      );
    } else {
      pulseScale.value = withDelay(
        delay + 200,
        withRepeat(
          withSequence(
            withTiming(1.06, { duration: 1350, easing: easeIO }),
            withTiming(0.98, { duration: 1350, easing: easeIO })
          ),
          -1,
          true
        )
      );
    }
  }, [id, entranceOpacity, entranceScale, floatY, tiltDeg, pulseScale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: entranceOpacity.value,
    transform: [
      { translateY: floatY.value },
      { rotate: `${tiltDeg.value}deg` },
      { scale: entranceScale.value * pulseScale.value },
    ],
  }));

  const renderIcon = () => {
    switch (id) {
      case "haircut":
        return (
          <ScissorsSvg
            size={size}
            handleColor={accent}
            bladeColor="#E9E4FF"
            outlineColor={primary}
          />
        );
      case "facial":
        return (
          <MirrorSvg
            size={size}
            accentColor={accent}
            glassColor={primary}
            outlineColor={primary}
          />
        );
      case "makeup":
        return (
          <CombSvg
            size={size}
            accentColor={accent}
            bodyColor={primary}
            outlineColor={primary}
          />
        );
      case "massage":
        return (
          <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
            <Defs>
              <LinearGradient id="hdLeaf" x1="8" y1="6" x2="25" y2="25" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor={primary} stopOpacity="0.34" />
                <Stop offset="100%" stopColor={accent} stopOpacity="0.18" />
              </LinearGradient>
            </Defs>
            <Path
              d="M25.5 6.5C16.2 6.5 8.5 12.6 8.5 21.6C8.5 23.4 8.9 24.9 9.5 26.2C18.5 26.2 25.5 19.0 25.5 6.5Z"
              fill="url(#hdLeaf)"
              stroke={primary}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <Path d="M7.5 26.5C11.5 22 16 17.5 21 13" stroke={primary} strokeWidth="2.1" strokeLinecap="round" />
            <Circle cx="8.5" cy="10" r="2" fill={accent} />
          </Svg>
        );
      case "nails":
      default:
        return (
          <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
            <Defs>
              <LinearGradient id="hdNailPolish" x1="12" y1="10" x2="20" y2="20" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#FFE082" stopOpacity="0.6" />
                <Stop offset="100%" stopColor={accent} stopOpacity="0.35" />
              </LinearGradient>
            </Defs>
            {/* Finger */}
            <Path
              d="M9.5 15C9.5 10.8 12.4 7.5 16 7.5C19.6 7.5 22.5 10.8 22.5 15V23.5C22.5 25.4 20.9 27 19 27H13C11.1 27 9.5 25.4 9.5 23.5V15Z"
              fill={primary}
              fillOpacity={0.14}
              stroke={primary}
              strokeWidth="2.1"
            />
            {/* Polished Nail */}
            <Path
              d="M12.5 13.8C12.5 11.7 14 10 16 10C18 10 19.5 11.7 19.5 13.8V18.8C19.5 19.8 18.7 20.5 17.8 20.5H14.2C13.3 20.5 12.5 19.8 12.5 18.8V13.8Z"
              fill="url(#hdNailPolish)"
              stroke={accent}
              strokeWidth="1.8"
            />
            {/* Nail shine */}
            <Path d="M14.6 13V16.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.85" />
          </Svg>
        );
    }
  };

  return <Animated.View style={animStyle}>{renderIcon()}</Animated.View>;
}

export default memo(DistrictCategoryIcon);
