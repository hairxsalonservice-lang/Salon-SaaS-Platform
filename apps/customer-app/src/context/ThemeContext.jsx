// src/context/ThemeContext.jsx
import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { Animated, Easing, Platform, useColorScheme, Appearance } from "react-native";
import * as NavigationBar from "expo-navigation-bar";
import { storage } from "../services/storage";
import { applyTheme } from "../theme";
import { isAndroid, MATERIAL_COLORS } from "../theme/platform";

const THEME_MODE_KEY = "@salon_app_theme_mode";
const THEME_PRESET_KEY = "@salon_app_theme_preset";

export const THEME_PRESETS = {
  violet: {
    id: "violet",
    label: "Electric Iris",
    swatch: "#7C5CFF",
    light: {
      primary: "#5E35B1",
      primaryActive: "#7C5CFF",
      onPrimary: "#FFFFFF",
      price: "#5E35B1",
      button: "#5E35B1",
      crimson: "#5E35B1",
      highlight: "#7C5CFF",
      gold: "#E09F1F",
      tabActive: "#5E35B1",
      tabActiveTint: "rgba(94, 53, 177, 0.10)",
      tabCenterBtn: "#5E35B1",
      auraLinear: ["#D4BEFF", "#E2D2FF", "#EFE7FE", "#F5F2FB", "#F7F6FA", "#F8F7FB"],
      auraKeyLight: ["rgba(132, 84, 255, 0.22)", "rgba(235, 130, 195, 0.09)", "rgba(248, 247, 251, 0)"],
      auraGlow: "#AE87FF",
      auraRim: "#F4A6D2",
    },
    dark: {
      primary: "#7C5CFF",
      primaryActive: "#957BFF",
      onPrimary: "#FFFFFF",
      price: "#957BFF",
      button: "#7C5CFF",
      crimson: "#7C5CFF",
      highlight: "#957BFF",
      gold: "#F5C451",
      tabActive: "#8E73FF",
      tabActiveTint: "rgba(124, 92, 255, 0.16)",
      tabCenterBtn: "#7C5CFF",
      tintStrong: "rgba(124, 92, 255, 0.16)",
      auraLinear: ["#3B1F7A", "#2A165C", "#1B103D", "#120E22", "#0E0C18", "#0C0B13"],
      auraKeyLight: ["rgba(148, 102, 255, 0.34)", "rgba(196, 86, 172, 0.12)", "rgba(12, 11, 19, 0)"],
      auraGlow: "#9274FF",
      auraRim: "#D464B8",
    },
  },
  copper: {
    id: "copper",
    label: "Velvet Copper",
    swatch: "#E06D44",
    light: {
      primary: "#C24D27",
      primaryActive: "#E06D44",
      onPrimary: "#FFFFFF",
      price: "#C24D27",
      button: "#C24D27",
      crimson: "#C24D27",
      highlight: "#E06D44",
      gold: "#D99B26",
      tabActive: "#C24D27",
      tabActiveTint: "rgba(194, 77, 39, 0.10)",
      tabCenterBtn: "#C24D27",
      auraLinear: ["#FAD3C4", "#FCE1D6", "#FDF0EA", "#FAF5F3", "#F9F7F8", "#F8F7FB"],
      auraKeyLight: ["rgba(224, 109, 68, 0.22)", "rgba(217, 155, 38, 0.10)", "rgba(248, 247, 251, 0)"],
      auraGlow: "#F28B66",
      auraRim: "#F5C451",
    },
    dark: {
      primary: "#FF8559",
      primaryActive: "#FFA27F",
      onPrimary: "#1D0E09",
      price: "#FFA27F",
      button: "#FF8559",
      crimson: "#FF8559",
      highlight: "#FFA27F",
      gold: "#F5C451",
      tabActive: "#FF8559",
      tabActiveTint: "rgba(255, 133, 89, 0.16)",
      tabCenterBtn: "#FF8559",
      tintStrong: "rgba(255, 133, 89, 0.16)",
      auraLinear: ["#5E2514", "#421A11", "#281210", "#170E12", "#100C12", "#0C0B13"],
      auraKeyLight: ["rgba(255, 133, 89, 0.30)", "rgba(245, 196, 81, 0.12)", "rgba(12, 11, 19, 0)"],
      auraGlow: "#FF8559",
      auraRim: "#F5C451",
    },
  },
  bordeaux: {
    id: "bordeaux",
    label: "Noir Bordeaux",
    swatch: "#A82454",
    light: {
      primary: "#8E1D46",
      primaryActive: "#B52B5C",
      onPrimary: "#FFFFFF",
      price: "#8E1D46",
      button: "#8E1D46",
      crimson: "#8E1D46",
      highlight: "#B52B5C",
      gold: "#D49B2A",
      tabActive: "#8E1D46",
      tabActiveTint: "rgba(142, 29, 70, 0.10)",
      tabCenterBtn: "#8E1D46",
      auraLinear: ["#F4C2D4", "#F8D5E2", "#FBE8EF", "#F9F3F6", "#F8F6F9", "#F8F7FB"],
      auraKeyLight: ["rgba(168, 36, 84, 0.20)", "rgba(212, 155, 42, 0.10)", "rgba(248, 247, 251, 0)"],
      auraGlow: "#D9668F",
      auraRim: "#F5C451",
    },
    dark: {
      primary: "#E85285",
      primaryActive: "#F47BA4",
      onPrimary: "#FFFFFF",
      price: "#F47BA4",
      button: "#E85285",
      crimson: "#E85285",
      highlight: "#F47BA4",
      gold: "#F5C451",
      tabActive: "#E85285",
      tabActiveTint: "rgba(232, 82, 133, 0.16)",
      tabCenterBtn: "#E85285",
      tintStrong: "rgba(232, 82, 133, 0.16)",
      auraLinear: ["#59132E", "#3F0F23", "#260C1A", "#160B15", "#0F0B13", "#0C0B13"],
      auraKeyLight: ["rgba(232, 82, 133, 0.30)", "rgba(245, 196, 81, 0.12)", "rgba(12, 11, 19, 0)"],
      auraGlow: "#E85285",
      auraRim: "#F5C451",
    },
  },
  sage: {
    id: "sage",
    label: "Botanical Sage",
    swatch: "#3B8C75",
    light: {
      primary: "#2A6F5B",
      primaryActive: "#3B8C75",
      onPrimary: "#FFFFFF",
      price: "#2A6F5B",
      button: "#2A6F5B",
      crimson: "#2A6F5B",
      highlight: "#3B8C75",
      gold: "#C9942A",
      tabActive: "#2A6F5B",
      tabActiveTint: "rgba(42, 111, 91, 0.10)",
      tabCenterBtn: "#2A6F5B",
      auraLinear: ["#C3E6DA", "#D4EFE6", "#E6F6F0", "#F2F9F6", "#F6F9F8", "#F8F7FB"],
      auraKeyLight: ["rgba(59, 140, 117, 0.22)", "rgba(233, 196, 106, 0.10)", "rgba(248, 247, 251, 0)"],
      auraGlow: "#57B89B",
      auraRim: "#E9C46A",
    },
    dark: {
      primary: "#5CD6B5",
      primaryActive: "#85E4CA",
      onPrimary: "#0A1F19",
      price: "#85E4CA",
      button: "#5CD6B5",
      crimson: "#5CD6B5",
      highlight: "#85E4CA",
      gold: "#E9C46A",
      tabActive: "#5CD6B5",
      tabActiveTint: "rgba(92, 214, 181, 0.16)",
      tabCenterBtn: "#5CD6B5",
      tintStrong: "rgba(92, 214, 181, 0.16)",
      auraLinear: ["#124236", "#0F3129", "#0D221F", "#0C1718", "#0C1014", "#0C0B13"],
      auraKeyLight: ["rgba(92, 214, 181, 0.28)", "rgba(233, 196, 106, 0.12)", "rgba(12, 11, 19, 0)"],
      auraGlow: "#5CD6B5",
      auraRim: "#E9C46A",
    },
  },
  cobalt: {
    id: "cobalt",
    label: "Astral Cobalt",
    swatch: "#4267F6",
    light: {
      primary: "#2C4CE0",
      primaryActive: "#4267F6",
      onPrimary: "#FFFFFF",
      price: "#2C4CE0",
      button: "#2C4CE0",
      crimson: "#2C4CE0",
      highlight: "#4267F6",
      gold: "#E09F1F",
      tabActive: "#2C4CE0",
      tabActiveTint: "rgba(44, 76, 224, 0.10)",
      tabCenterBtn: "#2C4CE0",
      auraLinear: ["#C2D1FF", "#D4E0FF", "#E7EEFF", "#F2F5FC", "#F6F7FB", "#F8F7FB"],
      auraKeyLight: ["rgba(66, 103, 246, 0.22)", "rgba(100, 223, 223, 0.10)", "rgba(248, 247, 251, 0)"],
      auraGlow: "#6B8BFF",
      auraRim: "#64DFDF",
    },
    dark: {
      primary: "#6B8BFF",
      primaryActive: "#91A9FF",
      onPrimary: "#0A1026",
      price: "#91A9FF",
      button: "#6B8BFF",
      crimson: "#6B8BFF",
      highlight: "#91A9FF",
      gold: "#F5C451",
      tabActive: "#6B8BFF",
      tabActiveTint: "rgba(107, 139, 255, 0.16)",
      tabCenterBtn: "#6B8BFF",
      tintStrong: "rgba(107, 139, 255, 0.16)",
      auraLinear: ["#152A6E", "#122052", "#10183A", "#0E1224", "#0D0E19", "#0C0B13"],
      auraKeyLight: ["rgba(107, 139, 255, 0.32)", "rgba(100, 223, 223, 0.12)", "rgba(12, 11, 19, 0)"],
      auraGlow: "#6B8BFF",
      auraRim: "#64DFDF",
    },
  },
};

export const LIGHT = {
  isDark: false,
  canvas: "#F8F7FB",
  canvasSoft: "#F1EEF8",
  surface: "#FFFFFF",
  ink: "#14111D",
  body: "#3C374B",
  muted: "#6D687A",
  mutedSoft: "#9B96A8",
  primary: "#5E35B1",
  primaryActive: "#7C5CFF",
  onPrimary: "#FFFFFF",
  price: "#5E35B1",
  button: "#5E35B1",
  crimson: "#5E35B1",
  highlight: "#7C5CFF",
  gold: "#E09F1F",
  auraColors: ["#E7DCFA", "#F5E8F5", "#F8F7FB"],
  hairline: "#EAE6F3",
  hairlineSoft: "#F2EFF9",
  hairlineStrong: "#D8D1E8",
  surfaceStrong: "#F1EEF8",
  thinking: "rgba(94, 53, 177, 0.12)",
  grep: "#F3F1F8",
  read: "#F3F1F8",
  edit: "#F3F1F8",
  done: "#5E35B1",
  error: "#D32F2F",
  errorBg: "rgba(211, 47, 47, 0.08)",
  success: "#2E7D32",
  successBg: "rgba(46, 125, 50, 0.08)",
  tabBg: "#FFFFFF",
  tabBorder: "#ECE9F2",
  tabActive: "#5E35B1",
  tabActiveTint: "rgba(94, 53, 177, 0.10)",
  tabCenterBtn: "#5E35B1",
  statusBar: "dark-content",
  navBarColor: "#FFFFFF",
  navBarButtonStyle: "dark",
};

export const DARK = {
  isDark: true,
  canvas: "#0C0B13",
  canvasSoft: "#151421",
  surface: "#151421",
  ink: "#FFFFFF",
  body: "#D8D4E6",
  muted: "#9D99AD",
  mutedSoft: "#635E75",
  primary: "#7C5CFF",
  primaryActive: "#957BFF",
  onPrimary: "#FFFFFF",
  price: "#957BFF",
  button: "#7C5CFF",
  crimson: "#7C5CFF",
  highlight: "#957BFF",
  gold: "#F5C451",
  auraColors: ["#2D1C59", "#17122B", "#0C0B13"],
  hairline: "rgba(255, 255, 255, 0.08)",
  hairlineSoft: "rgba(255, 255, 255, 0.04)",
  hairlineStrong: "rgba(255, 255, 255, 0.15)",
  surfaceStrong: "#1D1B2B",
  thinking: "rgba(124, 92, 255, 0.16)",
  grep: "#1B1927",
  read: "#1B1927",
  edit: "#1B1927",
  done: "#7C5CFF",
  error: "#FF6B6B",
  errorBg: "rgba(255, 107, 107, 0.12)",
  success: "#4ADE80",
  successBg: "rgba(74, 222, 128, 0.12)",
  tabBg: "#0D0C14",
  tabBorder: "rgba(255, 255, 255, 0.08)",
  tabActive: "#8E73FF",
  tabActiveTint: "rgba(124, 92, 255, 0.16)",
  tabCenterBtn: "#7C5CFF",
  statusBar: "light-content",
  navBarColor: "#09080E",
  navBarButtonStyle: "light",
};

const ThemeContext = createContext({
  theme: LIGHT,
  isDark: false,
  themeMode: "system",
  setThemeMode: () => { },
  themePreset: "violet",
  setThemePreset: () => { },
  themePresets: THEME_PRESETS,
  toggleTheme: () => { },
  toggleAnim: null,
});

export function ThemeProvider({ children }) {
  const systemColorScheme = useColorScheme();
  const [deviceScheme, setDeviceScheme] = useState(Appearance.getColorScheme() || "light");
  const [themeMode, setThemeModeState] = useState("system");
  const [themePreset, setThemePresetState] = useState("violet");

  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setDeviceScheme(colorScheme || "light");
    });
    return () => subscription.remove();
  }, []);

  const activeSystemDark = (systemColorScheme || deviceScheme) === "dark";

  const [isDark, setIsDark] = useState(activeSystemDark);
  const toggleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let activeIsDark = false;
    if (themeMode === "dark") {
      activeIsDark = true;
    } else if (themeMode === "light") {
      activeIsDark = false;
    } else {
      activeIsDark = activeSystemDark;
    }

    const activePresetObj = THEME_PRESETS[themePreset] || THEME_PRESETS.violet;
    const presetColors = activeIsDark ? activePresetObj.dark : activePresetObj.light;

    applyTheme(activeIsDark, presetColors);
    setIsDark(activeIsDark);
    toggleAnim.setValue(activeIsDark ? 1 : 0);

    if (Platform.OS === "android") {
      const mc = activeIsDark ? MATERIAL_COLORS.dark : MATERIAL_COLORS.light;
      if (NavigationBar && typeof NavigationBar.setBackgroundColorAsync === 'function') {
        NavigationBar.setBackgroundColorAsync(mc.canvas).catch(() => { });
      }
      if (NavigationBar && typeof NavigationBar.setButtonStyleAsync === 'function') {
        NavigationBar.setButtonStyleAsync(activeIsDark ? "light" : "dark").catch(() => { });
      }
    }
  }, [themeMode, themePreset, activeSystemDark]);

  useEffect(() => {
    const loadThemeMode = async () => {
      try {
        const [savedMode, savedPreset] = await Promise.all([
          storage.getItem(THEME_MODE_KEY),
          storage.getItem(THEME_PRESET_KEY),
        ]);
        if (savedMode && ["light", "dark", "system"].includes(savedMode)) {
          setThemeModeState(savedMode);
        } else {
          setThemeModeState("system");
        }
        if (savedPreset && THEME_PRESETS[savedPreset]) {
          setThemePresetState(savedPreset);
        }
      } catch (e) { }
    };
    loadThemeMode();
  }, []);

  const setThemeMode = async (mode) => {
    if (!["light", "dark", "system"].includes(mode)) return;
    setThemeModeState(mode);

    const activeIsDark = mode === "dark" || (mode === "system" && activeSystemDark);
    const activePresetObj = THEME_PRESETS[themePreset] || THEME_PRESETS.violet;
    applyTheme(activeIsDark, activeIsDark ? activePresetObj.dark : activePresetObj.light);
    setIsDark(activeIsDark);

    Animated.timing(toggleAnim, {
      toValue: activeIsDark ? 1 : 0,
      duration: 300,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();

    try {
      await storage.setItem(THEME_MODE_KEY, mode);
      await storage.removeItem("@salon_app_theme");
    } catch (e) { }
  };

  const setThemePreset = async (presetId) => {
    if (!THEME_PRESETS[presetId]) return;
    setThemePresetState(presetId);
    const activePresetObj = THEME_PRESETS[presetId];
    applyTheme(isDark, isDark ? activePresetObj.dark : activePresetObj.light);
    try {
      await storage.setItem(THEME_PRESET_KEY, presetId);
    } catch (e) { }
  };

  const toggleTheme = async () => {
    const nextMode = isDark ? "light" : "dark";
    await setThemeMode(nextMode);
  };

  const baseTheme = isDark ? DARK : LIGHT;
  const activePresetObj = THEME_PRESETS[themePreset] || THEME_PRESETS.violet;
  const presetTokens = isDark ? activePresetObj.dark : activePresetObj.light;
  const theme = isAndroid
    ? { ...baseTheme, ...(isDark ? MATERIAL_COLORS.dark : MATERIAL_COLORS.light), ...presetTokens }
    : { ...baseTheme, ...presetTokens };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark,
        themeMode,
        setThemeMode,
        themePreset,
        setThemePreset,
        themePresets: THEME_PRESETS,
        toggleTheme,
        toggleAnim,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
