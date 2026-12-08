// src/components/SalonSvgAssets.jsx
// Crisp, pixel-aligned 32x32 HD dual-tone vector icons for salon tools
import React, { memo } from "react";
import Svg, { Defs, LinearGradient, Stop, Path, Circle, Rect, Line } from "react-native-svg";

export const ScissorsSvg = memo(function ScissorsSvg({
  size = 28,
  handleColor = "#F5C451",
  bladeColor = "#EDE9FE",
  outlineColor = "#7C5CFF",
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="hdBlade" x1="6" y1="5" x2="26" y2="22" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="100%" stopColor={bladeColor} />
        </LinearGradient>
        <LinearGradient id="hdGold" x1="4" y1="18" x2="18" y2="28" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFE082" />
          <Stop offset="100%" stopColor={handleColor} />
        </LinearGradient>
      </Defs>
      {/* Blades */}
      <Path
        d="M25.5 6.5L12.5 19.5"
        stroke="url(#hdBlade)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <Path
        d="M25.5 22.5L12.5 12.5"
        stroke="url(#hdBlade)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Pivot */}
      <Circle cx="16.2" cy="15.8" r="1.6" fill={outlineColor} stroke="#FFFFFF" strokeWidth="0.9" />
      {/* Finger rings */}
      <Circle cx="9" cy="22.5" r="3.6" stroke="url(#hdGold)" strokeWidth="2.2" fill={handleColor} fillOpacity={0.18} />
      <Circle cx="9" cy="9.5" r="3.6" stroke="url(#hdGold)" strokeWidth="2.2" fill={handleColor} fillOpacity={0.18} />
    </Svg>
  );
});

export const MirrorSvg = memo(function MirrorSvg({
  size = 28,
  accentColor = "#F5C451",
  glassColor = "#7C5CFF",
  outlineColor = "#E6E0FF",
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id="hdMirrorGlass" x1="8" y1="4" x2="24" y2="20" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.48" />
          <Stop offset="100%" stopColor={glassColor} stopOpacity="0.22" />
        </LinearGradient>
      </Defs>
      {/* Mirror glass */}
      <Circle cx="16" cy="12" r="8.2" fill="url(#hdMirrorGlass)" stroke={outlineColor} strokeWidth="2.1" />
      {/* Specular shine */}
      <Path d="M12.2 8.8L15.4 5.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.8" />
      <Path d="M11.5 13.5L17.5 7.6" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.55" />
      {/* Stand & base */}
      <Path d="M16 20.5V27" stroke={outlineColor} strokeWidth="2.1" strokeLinecap="round" />
      <Path d="M10.5 27.5H21.5" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" />
      {/* Side pivot accents */}
      <Circle cx="6.2" cy="12" r="1.4" fill={accentColor} />
      <Circle cx="25.8" cy="12" r="1.4" fill={accentColor} />
    </Svg>
  );
});

export const CombSvg = memo(function CombSvg({
  size = 28,
  accentColor = "#F5C451",
  bodyColor = "#EDE9FE",
  outlineColor = "#7C5CFF",
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* Spine */}
      <Rect
        x="11"
        y="4.5"
        width="5"
        height="16.5"
        rx="2.5"
        fill={outlineColor}
        fillOpacity={0.22}
        stroke={outlineColor}
        strokeWidth="2"
      />
      {/* Handle */}
      <Path
        d="M13.5 21V27.5"
        stroke={accentColor}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Crisp teeth */}
      <Line x1="16.5" y1="6.8" x2="22.5" y2="6.8" stroke={bodyColor} strokeWidth="1.9" strokeLinecap="round" />
      <Line x1="16.5" y1="10.1" x2="22.5" y2="10.1" stroke={bodyColor} strokeWidth="1.9" strokeLinecap="round" />
      <Line x1="16.5" y1="13.4" x2="22.5" y2="13.4" stroke={bodyColor} strokeWidth="1.9" strokeLinecap="round" />
      <Line x1="16.5" y1="16.7" x2="22.5" y2="16.7" stroke={bodyColor} strokeWidth="1.9" strokeLinecap="round" />
      <Line x1="16.5" y1="19.6" x2="22.5" y2="19.6" stroke={bodyColor} strokeWidth="1.9" strokeLinecap="round" />
    </Svg>
  );
});

export const RazorSvg = memo(function RazorSvg({
  size = 28,
  accentColor = "#F5C451",
  bladeColor = "#EDE9FE",
  outlineColor = "#7C5CFF",
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* Blade */}
      <Path
        d="M6 12.5H20.5C22.4 12.5 24 11.2 24.5 9.5L19.5 7.5H7.5C6.2 7.5 5.5 9 6 12.5Z"
        fill={bladeColor}
        fillOpacity={0.26}
        stroke={outlineColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Handle */}
      <Path
        d="M23 9.5L11.5 25.5"
        stroke={accentColor}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <Circle cx="23" cy="9.5" r="1.6" fill="#FFFFFF" stroke={outlineColor} strokeWidth="1" />
    </Svg>
  );
});
