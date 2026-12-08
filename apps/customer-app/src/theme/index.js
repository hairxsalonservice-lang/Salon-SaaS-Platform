// src/theme/index.js
// HairX Premium Design System — Dark-first, Oswald display + DM Sans body

// ── Color Tokens ───────────────────────────────────────────────
// Dark mode is the premium default. Coral pops on deep black.
export const C = {
  // Brand coral — the signature color
  main: "#FF6082",
  primary: "#FF6082",
  brand: "#FF6082",
  accent: "#FF6082",
  price: "#FF6082",
  button: "#FF6082",
  highlight: "#FF6082",

  // Brand shades
  crimson: "#FF6082",
  crimsonDark: "#E54D6D",
  crimsonLight: "#FF8CA5",
  crimsonTint: "rgba(255, 96, 130, 0.10)",
  crimsonTintStrong: "rgba(255, 96, 130, 0.18)",

  // Legacy aliases (mapped to coral)
  purple: "#FF6082",
  purpleDark: "#E54D6D",
  purpleLight: "#FF8CA5",
  purpleTint: "rgba(255, 96, 130, 0.12)",

  gold: "#FF6082",
  goldDark: "#E54D6D",
  goldLight: "#FF8CA5",
  goldTint: "rgba(255, 96, 130, 0.10)",
  goldTintStrong: "rgba(255, 96, 130, 0.18)",

  // Foreground
  dark: "#1A1A2E",
  charcoal: "#1A1A2E",
  ink: "#1A1A2E",

  // Surfaces
  bg: "#FFFFFF",
  bgWarm: "#FFFFFF",
  lifted: "#F5F3F4",
  surface: "#FFFFFF",
  card: "#FFFFFF",
  cardBg: "#FFFFFF",
  bone: "#F5F3F4",
  overlay: "rgba(0, 0, 0, 0.45)",
  shimmer: "#E8E6E4",

  light: "#FFFFFF",
  lightGrey: "#F5F3F4",
  lightGreyBorder: "#E8E0E2",

  // Text hierarchy
  textPrimary: "#1A1A2E",
  textSecondary: "#3D3D52",
  body: "#3D3D52",
  textMuted: "#8A8A9A",
  textLight: "#FFFFFF",
  dustTaupe: "#8A8A9A",
  mutedSoft: "#8A8A9A",

  // Borders
  border: "#E8E0E2",
  borderLight: "#F5F3F4",
  borderDark: "#D0C8CA",
  divider: "#E8E0E2",

  // Semantic
  error: "#D32F2F",
  errorText: "#D32F2F",
  errorBg: "rgba(211, 47, 47, 0.08)",

  success: "#2E7D32",
  successText: "#2E7D32",
  successBg: "rgba(46, 125, 50, 0.08)",

  info: "#FF6082",
  infoBg: "rgba(255, 96, 130, 0.12)",

  warning: "#E65100",
  warningBg: "rgba(230, 81, 0, 0.08)",

  muted: "#8A8A9A",
  text: "#1A1A2E",

  heart: "#FF6082",
  verified: "#FF6082",

  // Tab bar
  tabActive: "#FF6082",
  tabActiveTint: "rgba(255, 96, 130, 0.10)",
  tabCenterBtn: "#FF6082",

  green: "#2E7D32",
  blue: "#FF6082",
  blur: "rgba(255, 255, 255, 0.85)",

  // Utility surfaces
  thinking: "rgba(255, 96, 130, 0.12)",
  grep: "#F5F3F4",
  read: "#F5F3F4",
  edit: "#F5F3F4",
  done: "#FF6082",

  // Gradient arrays for LinearGradient
  gradient: ["#FF6082", "#FF8CA5"],
  gradientDark: ["#FF6082", "#E54D6D"],
};

export function applyTheme(isDark, presetColors = null) {
  if (isDark) {
    // ── DARK MODE: District Midnight Aura (Soft) ──
    C.bg = "#0C0B13";
    C.bgWarm = "#0C0B13";
    C.lifted = "#1D1B2B";
    C.surface = "#151421";
    C.card = "#151421";
    C.cardBg = "#1D1B2B";
    C.bone = "#1D1B2B";
    C.light = "#151421";
    C.lightGrey = "#1D1B2B";
    C.lightGreyBorder = "rgba(255, 255, 255, 0.09)";
    C.overlay = "rgba(0, 0, 0, 0.65)";
    C.shimmer = "#1B1927";

    C.main = presetColors?.primary || "#7C5CFF";
    C.primary = presetColors?.primary || "#7C5CFF";
    C.brand = presetColors?.primary || "#7C5CFF";
    C.accent = presetColors?.primary || "#7C5CFF";
    C.price = presetColors?.primaryActive || "#957BFF";
    C.button = presetColors?.primary || "#7C5CFF";
    C.highlight = presetColors?.primaryActive || "#957BFF";
    C.crimson = presetColors?.primary || "#7C5CFF";
    C.gold = presetColors?.gold || "#F5C451";
    C.goldDark = "#E09F1F";
    C.goldLight = "#F8D57E";
    C.goldTint = "rgba(245, 196, 81, 0.15)";
    C.goldTintStrong = "rgba(245, 196, 81, 0.25)";
    C.crimsonTint = "rgba(124, 92, 255, 0.14)";
    C.crimsonTintStrong = "rgba(124, 92, 255, 0.24)";

    C.ink = "#FFFFFF";
    C.dark = "#FFFFFF";
    C.charcoal = "#FFFFFF";
    C.text = "#FFFFFF";
    C.textPrimary = "#FFFFFF";
    C.textSecondary = "#D8D4E6";
    C.body = "#D8D4E6";
    C.textMuted = "#9D99AD";
    C.dustTaupe = "#9D99AD";
    C.muted = "#9D99AD";
    C.mutedSoft = "#635E75";

    C.border = "rgba(255, 255, 255, 0.09)";
    C.borderLight = "rgba(255, 255, 255, 0.05)";
    C.borderDark = "rgba(255, 255, 255, 0.16)";
    C.divider = "rgba(255, 255, 255, 0.09)";

    C.error = "#FF6B6B";
    C.errorText = "#FF6B6B";
    C.errorBg = "rgba(255, 107, 107, 0.12)";

    C.success = "#4ADE80";
    C.successText = "#4ADE80";
    C.successBg = "rgba(74, 222, 128, 0.12)";

    C.info = "#8E73FF";
    C.infoBg = "rgba(124, 92, 255, 0.15)";

    C.warning = "#F5C451";
    C.warningBg = "rgba(245, 196, 81, 0.14)";

    C.thinking = "rgba(124, 92, 255, 0.16)";
    C.tabActive = presetColors?.primaryActive || "#8E73FF";
    C.tabActiveTint = presetColors?.tintStrong || "rgba(124, 92, 255, 0.16)";
    C.tabCenterBtn = presetColors?.primary || "#7C5CFF";
    C.grep = "#1B1927";
    C.read = "#1B1927";
    C.edit = "#1B1927";
    C.done = presetColors?.primary || "#7C5CFF";

    C.heart = presetColors?.primary || "#7C5CFF";
    C.verified = presetColors?.primary || "#7C5CFF";
    C.blur = "rgba(13, 12, 20, 0.88)";

    C.gradient = [presetColors?.primary || "#7C5CFF", presetColors?.primaryActive || "#957BFF"];
    C.gradientDark = ["#26184A", "#09080E"];
  } else {
    // ── LIGHT MODE: District Lavender Dusk (Soft) ──
    C.bg = "#F8F7FB";
    C.bgWarm = "#F8F7FB";
    C.lifted = "#F1EEF8";
    C.surface = "#FFFFFF";
    C.card = "#FFFFFF";
    C.cardBg = "#FFFFFF";
    C.bone = "#F1EEF8";
    C.light = "#FFFFFF";
    C.lightGrey = "#F3F1F8";
    C.lightGreyBorder = "#ECE9F2";
    C.overlay = "rgba(20, 17, 29, 0.45)";
    C.shimmer = "#ECE9F2";

    C.main = presetColors?.primary || "#5E35B1";
    C.primary = presetColors?.primary || "#5E35B1";
    C.brand = presetColors?.primary || "#5E35B1";
    C.accent = presetColors?.primaryActive || "#7C5CFF";
    C.price = presetColors?.primary || "#5E35B1";
    C.button = presetColors?.primary || "#5E35B1";
    C.highlight = presetColors?.primaryActive || "#7C5CFF";
    C.crimson = presetColors?.primary || "#5E35B1";
    C.gold = presetColors?.gold || "#E09F1F";
    C.goldDark = "#B87D0B";
    C.goldLight = "#F5C451";
    C.goldTint = "rgba(224, 159, 31, 0.12)";
    C.goldTintStrong = "rgba(224, 159, 31, 0.22)";
    C.crimsonTint = "rgba(94, 53, 177, 0.10)";
    C.crimsonTintStrong = "rgba(94, 53, 177, 0.18)";

    C.ink = "#14111D";
    C.dark = "#14111D";
    C.charcoal = "#14111D";
    C.text = "#14111D";
    C.textPrimary = "#14111D";
    C.textSecondary = "#3C374B";
    C.body = "#3C374B";
    C.textMuted = "#6D687A";
    C.dustTaupe = "#6D687A";
    C.muted = "#6D687A";
    C.mutedSoft = "#9B96A8";

    C.border = "#ECE9F2";
    C.borderLight = "#F3F1F8";
    C.borderDark = "#DCD6EA";
    C.divider = "#ECE9F2";

    C.thinking = "rgba(94, 53, 177, 0.12)";
    C.tabActive = "#5E35B1";
    C.tabActiveTint = "rgba(94, 53, 177, 0.10)";
    C.tabCenterBtn = "#5E35B1";
    C.grep = "#F3F1F8";
    C.read = "#F3F1F8";
    C.edit = "#F3F1F8";
    C.done = "#5E35B1";

    C.error = "#D32F2F";
    C.errorText = "#D32F2F";
    C.errorBg = "rgba(211, 47, 47, 0.08)";

    C.success = "#2E7D32";
    C.successText = "#2E7D32";
    C.successBg = "rgba(46, 125, 50, 0.08)";

    C.info = "#5E35B1";
    C.infoBg = "rgba(94, 53, 177, 0.12)";

    C.warning = "#E09F1F";
    C.warningBg = "rgba(224, 159, 31, 0.10)";

    C.heart = "#5E35B1";
    C.verified = "#5E35B1";
    C.blur = "rgba(250, 250, 252, 0.88)";

    C.gradient = ["#5E35B1", "#7C5CFF"];
    C.gradientDark = ["#5E35B1", "#4527A0"];
  }

  if (TYPO) {
    if (TYPO.eyebrow) TYPO.eyebrow.color = C.main;
    if (TYPO.screenTitle) TYPO.screenTitle.color = C.textPrimary;
    if (TYPO.sectionTitle) TYPO.sectionTitle.color = C.textPrimary;
    if (TYPO.cardTitle) TYPO.cardTitle.color = C.textPrimary;
    if (TYPO.bodyText) TYPO.bodyText.color = C.textSecondary;
    if (TYPO.badgeText) TYPO.badgeText.color = C.textPrimary;
    if (TYPO.navLink) TYPO.navLink.color = C.textPrimary;
    if (TYPO.cardMeta) TYPO.cardMeta.color = C.textMuted;
    if (TYPO.caption) TYPO.caption.color = C.textMuted;
    if (TYPO.metadata) TYPO.metadata.color = C.textMuted;
  }
}

// ── Font Families ──────────────────────────────────────────────
// Display: Oswald — bold, condensed, for headlines and titles
// Body: DM Sans — clean, readable, for paragraphs and UI text
export const FONT_FAMILY = {
  // Display (Oswald) — headlines, titles, hero text
  display: "Oswald_600SemiBold",
  displayMedium: "Oswald_500Medium",
  displayBold: "Oswald_700Bold",
  displayRegular: "Oswald_400Regular",

  // Body (DM Sans) — readable text, UI labels, descriptions
  primary: "DMSans_400Regular",
  body: "DMSans_400Regular",
  bodyMedium: "DMSans_500Medium",
  bodySemiBold: "DMSans_600SemiBold",
  bodyBold: "DMSans_700Bold",

  // Semantic aliases
  serif: "Oswald_600SemiBold",
  code: "DMSans_400Regular",
};
export const FF = FONT_FAMILY;

// ── Font Sizes ─────────────────────────────────────────────────
export const FONT_SIZE = {
  badge: 11,
  caption: 12,
  eyebrow: 11,
  sub: 13,
  cardMeta: 13,
  subheadline: 14,
  bodySm: 14,
  body: 15,
  bodyLg: 16,
  button: 15,
  cardTitle: 17,
  titleSm: 18,
  title: 22,
  titleLg: 24,
  headline: 30,
  hero: 34,
  display: 40,
};
export const FS = FONT_SIZE;

// ── Font Weights ───────────────────────────────────────────────
export const FONT_WEIGHT = {
  regular: "400",
  body: "400",
  medium: "500",
  semiBold: "600",
  bold: "700",
  heavy: "800",
  black: "900",
};
export const FW = FONT_WEIGHT;

// ── Spacing (4px grid) ────────────────────────────────────────
export const SPACING = {
  none: 0,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  huge: 48,
  jumbo: 64,
  section: 80,
};
export const S = SPACING;

// ── Platform tokens ────────────────────────────────────────────
import {
  PLATFORM_RADIUS,
  PLATFORM_SHADOWS,
  PLATFORM_SPACING,
  PLATFORM_TYPO,
  PLATFORM_PRESS,
  getPlatformCardStyle,
  getPlatformInputStyle,
  getPlatformButtonStyle,
} from "./platform";

export const RADIUS = PLATFORM_RADIUS;
export const R = RADIUS;
export const SHADOWS = PLATFORM_SHADOWS;

export {
  PLATFORM_RADIUS,
  PLATFORM_SHADOWS,
  PLATFORM_SPACING,
  PLATFORM_TYPO,
  PLATFORM_PRESS,
  getPlatformCardStyle,
  getPlatformInputStyle,
  getPlatformButtonStyle,
};

// ── Typography Presets ─────────────────────────────────────────
// Display presets use Oswald, body presets use DM Sans
export const TYPO = {
  eyebrow: {
    fontFamily: FONT_FAMILY.bodySemiBold,
    fontSize: FONT_SIZE.eyebrow,
    color: C.main,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  headline: {
    fontFamily: FONT_FAMILY.displayBold,
    fontSize: FONT_SIZE.headline,
    color: C.ink,
    lineHeight: FONT_SIZE.headline * 1.2,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  subheadline: {
    fontFamily: FONT_FAMILY.bodyMedium,
    fontSize: FONT_SIZE.subheadline,
    color: C.muted,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  screenTitle: {
    fontFamily: FONT_FAMILY.displayBold,
    fontSize: FONT_SIZE.hero,
    color: C.textPrimary,
    letterSpacing: 0.2,
    lineHeight: FONT_SIZE.hero * 1.15,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.display,
    fontSize: FONT_SIZE.titleLg,
    color: C.textPrimary,
    letterSpacing: 0.2,
    lineHeight: FONT_SIZE.titleLg * 1.25,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.displayMedium,
    fontSize: FONT_SIZE.cardTitle,
    color: C.textPrimary,
    letterSpacing: 0.1,
  },
  cardMeta: {
    fontFamily: FONT_FAMILY.body,
    fontSize: FONT_SIZE.cardMeta,
    color: C.textMuted,
    letterSpacing: 0.1,
  },
  bodyText: {
    fontFamily: FONT_FAMILY.body,
    fontSize: FONT_SIZE.body,
    color: C.textSecondary,
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  caption: {
    fontFamily: FONT_FAMILY.body,
    fontSize: FONT_SIZE.caption,
    color: C.textMuted,
    letterSpacing: 0.2,
  },
  metadata: {
    fontFamily: FONT_FAMILY.body,
    fontSize: FONT_SIZE.sub,
    color: C.textMuted,
    letterSpacing: 0.15,
    lineHeight: 18,
  },
  badgeText: {
    fontFamily: FONT_FAMILY.bodySemiBold,
    fontSize: FONT_SIZE.caption,
    color: C.textPrimary,
    letterSpacing: 1.0,
    textTransform: "uppercase",
  },
  navLink: {
    fontFamily: FONT_FAMILY.bodyMedium,
    fontSize: FONT_SIZE.bodySm,
    color: C.textPrimary,
    letterSpacing: 0.1,
  },
  price: {
    fontFamily: FONT_FAMILY.displayBold,
    fontSize: FONT_SIZE.title,
    color: C.price,
    letterSpacing: 0.1,
    lineHeight: FONT_SIZE.title * 1.2,
  },
  button: {
    fontFamily: FONT_FAMILY.bodySemiBold,
    fontSize: FONT_SIZE.button,
    letterSpacing: 0.3,
  },
};
