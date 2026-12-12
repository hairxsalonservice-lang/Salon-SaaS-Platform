// src/screen/LoginScreen.jsx
import React, { useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "../theme";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import DistrictAmbientAura from "../components/DistrictAmbientAura";
import ErrorCardModal from "../components/ErrorCardModal";
import ForgotPasswordModal from "../components/ForgotPasswordModal";
import AppleSignInButton from "../components/AppleSignInButton";
import GoogleSignInButton from "../components/GoogleSignInButton";
import SpringTouchable from "../components/SpringTouchable";
import { signInWithGoogleDirect } from "../services/googleAuthService";

// Deliberately loose: catches typos like a missing "@" or domain; the server does the real check
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen({ navigate, goBack, routeParams }) {
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme, isDark), [theme, isDark]);
  const primary = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const gold = theme?.gold || "#F5C451";
  const inkColor = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const mutedColor = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const topInset = Math.max(insets.top, isAndroid ? (StatusBar.currentHeight || 24) : 12) + 8;
  const bottomInset = isAndroid ? Math.max(insets.bottom, 36) + 16 : Math.max(insets.bottom, 20) + 16;

  const { login, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForgotModal, setShowForgotModal] = useState(false);

  const passwordRef = useRef(null);

  // After any successful sign-in, continue to where the user was headed
  const goAfterSignIn = () => {
    if (!navigate) return;
    if (routeParams?.redirectTo) navigate(routeParams.redirectTo, routeParams.redirectData);
    else navigate("Home");
  };

  const handleLogin = async () => {
    if (loading) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError("Please enter both email and password.");
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    setError("");
    setLoading(true);
    const res = await login(cleanEmail, password, { remember: true });
    setLoading(false);

    if (res.success) {
      goAfterSignIn();
    } else {
      setError(res.error || "Login failed");
    }
  };

  const handleGoogleLogin = async () => {
    if (loading) return;
    setError("");
    setLoading(true);
    const res = await signInWithGoogleDirect(loginWithGoogle);
    setLoading(false);
    if (res.success) {
      goAfterSignIn();
    } else if (!res.cancelled && res.error) {
      setError(res.error);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <DistrictAmbientAura isDark={isDark} height={420} variant="login" />
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor="transparent" translucent />

      {/* Pinned Top Navigation Bar */}
      <View
        style={[
          styles.topNav,
          {
            paddingTop: topInset,
            justifyContent: routeParams?.hideBack ? "flex-end" : "space-between",
          },
        ]}
      >
        {!routeParams?.hideBack && goBack ? (
          <SpringTouchable style={styles.backBtn} onPress={goBack} scaleTo={0.9}>
            <Ionicons name="arrow-back" size={20} color={inkColor} />
          </SpringTouchable>
        ) : (
          !routeParams?.hideBack && <View style={{ width: 38 }} />
        )}

        {routeParams?.hideBack && (
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={() => navigate && navigate("Home")}
            activeOpacity={0.7}
          >
            <Text style={styles.skipText}>Skip</Text>
            <Ionicons name="chevron-forward" size={15} color={primary} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mainContent}>
          {/* Clean Editorial Header */}
          <View style={styles.headerBlock}>
            <Text style={styles.titleText}>Welcome back</Text>
            <Text style={styles.subtitleText}>Sign in to your HairX account</Text>
          </View>

          {/* Form Container */}
          <View style={styles.formContainer}>
            <ErrorCardModal
              visible={!!error}
              title="Sign In Error"
              message={error}
              onClose={() => setError("")}
            />

            {/* Email Field */}
            <View style={styles.inputPill}>
              <Ionicons name="mail-outline" size={18} color={mutedColor} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Email address"
                placeholderTextColor={mutedColor}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => passwordRef.current?.focus()}
                value={email}
                onChangeText={setEmail}
              />
            </View>

            {/* Password Field */}
            <View style={[styles.inputPill, { marginBottom: 10 }]}>
              <Ionicons name="lock-closed-outline" size={18} color={mutedColor} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Password"
                placeholderTextColor={mutedColor}
                ref={passwordRef}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword(!showPassword)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={mutedColor}
                />
              </TouchableOpacity>
            </View>

            {/* Forgot Password */}
            <View style={styles.forgotRow}>
              <TouchableOpacity
                onPress={() => setShowForgotModal(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            </View>

            {/* Primary Action Button */}
            <SpringTouchable
              style={styles.signInBtn}
              onPress={handleLogin}
              disabled={loading}
              scaleTo={0.97}
              hapticType="medium"
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.signInBtnText}>Sign in</Text>
              )}
            </SpringTouchable>
          </View>
        </View>

        {/* Anchored Bottom Section */}
        <View style={styles.bottomSection}>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.socialRow}>
            <GoogleSignInButton
              onPress={handleGoogleLogin}
              disabled={loading}
              variant="circle"
            />
            <AppleSignInButton
              onSuccess={goAfterSignIn}
              onError={(err) => setError(typeof err === "string" ? err : err?.message || "Apple sign-in failed")}
              variant="circle"
            />
          </View>

          <View style={styles.footerBlock}>
            <Text style={styles.noAccountText}>New to HairX? </Text>
            <TouchableOpacity onPress={() => navigate && navigate("Register", routeParams)}>
              <Text style={styles.signUpText}>Create account</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={() => navigate && navigate("Legal")} activeOpacity={0.7}>
            <Text style={styles.legalHint}>
              By continuing, you agree to HairX{" "}
              <Text style={{ textDecorationLine: "underline" }}>Terms & Privacy Policy</Text>
            </Text>
          </TouchableOpacity>
        </View>

        <ForgotPasswordModal
          visible={showForgotModal}
          onClose={() => setShowForgotModal(false)}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function getStyles(theme, isDark) {
  const accentColor = theme?.primary || (isDark ? "#7C5CFF" : "#5E35B1");
  const bg = theme?.canvas || (isDark ? "#0C0B13" : "#F8F7FB");
  const surface = isDark ? "#161424" : "#FFFFFF";
  const border = isDark ? "rgba(167, 139, 250, 0.22)" : "rgba(94, 53, 177, 0.12)";
  const ink = theme?.ink || (isDark ? "#FFFFFF" : "#151226");
  const muted = theme?.muted || (isDark ? "#9E98B8" : "#6D6782");

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    scrollContent: {
      paddingHorizontal: 24,
      paddingTop: 28,
      flexGrow: 1,
      justifyContent: "space-between",
    },
    mainContent: {
      width: "100%",
    },
    bottomSection: {
      width: "100%",
      paddingTop: 24,
    },
    topNav: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingBottom: 6,
      zIndex: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.90)",
      borderWidth: 1,
      borderColor: border,
    },
    skipBtn: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 7,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: isDark ? "rgba(15, 12, 28, 0.68)" : "rgba(255, 255, 255, 0.90)",
      borderWidth: 1,
      borderColor: border,
    },
    skipText: {
      fontSize: 13,
      fontFamily: "DMSans_600SemiBold",
      color: accentColor,
      marginRight: 2,
    },
    headerBlock: {
      marginBottom: 32,
    },
    titleText: {
      fontFamily: "DMSans_700Bold",
      fontSize: 28,
      color: ink,
      letterSpacing: -0.5,
      marginBottom: 6,
    },
    subtitleText: {
      fontSize: 14.5,
      fontFamily: "DMSans_400Regular",
      color: muted,
    },
    formContainer: {
      width: "100%",
    },
    inputPill: {
      flexDirection: "row",
      alignItems: "center",
      height: 54,
      borderRadius: 16,
      paddingHorizontal: 16,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: border,
      marginBottom: 14,
    },
    inputIcon: {
      marginRight: 12,
    },
    input: {
      flex: 1,
      height: "100%",
      fontSize: 15,
      color: ink,
      fontFamily: "DMSans_500Medium",
    },
    eyeBtn: {
      padding: 6,
    },
    forgotRow: {
      alignItems: "flex-end",
      marginBottom: 24,
    },
    forgotText: {
      fontSize: 13,
      fontFamily: "DMSans_600SemiBold",
      color: accentColor,
    },
    signInBtn: {
      height: 54,
      borderRadius: 999,
      backgroundColor: accentColor,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 28,
      shadowColor: accentColor,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.34,
      shadowRadius: 14,
      elevation: 6,
    },
    signInBtnText: {
      color: "#FFFFFF",
      fontSize: 16,
      fontFamily: "DMSans_700Bold",
      letterSpacing: 0.2,
    },
    dividerRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 22,
      gap: 12,
    },
    dividerLine: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: border,
    },
    dividerText: {
      fontSize: 12.5,
      fontFamily: "DMSans_500Medium",
      color: muted,
    },
    socialRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 16,
      marginBottom: 24,
    },
    footerBlock: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 14,
    },
    legalHint: {
      fontSize: 11.5,
      fontFamily: "DMSans_400Regular",
      color: muted,
      textAlign: "center",
      opacity: 0.75,
    },
    noAccountText: {
      fontSize: 14,
      fontFamily: "DMSans_400Regular",
      color: muted,
    },
    signUpText: {
      fontSize: 14,
      fontFamily: "DMSans_700Bold",
      color: accentColor,
    },
  });
}
