// src/screen/EditProfileScreen.jsx
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
  StatusBar,
  Alert,
  Modal,
  KeyboardAvoidingView,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { authService } from "../services/authService";
import { C, FF } from "../theme";

const MALE_AVATAR_ASSET = require("../../assets/male-avatar.png");
const FEMALE_AVATAR_ASSET = require("../../assets/female-avatar.png");

const TOP_INSET = Platform.OS === "ios" ? 52 : (StatusBar.currentHeight ? StatusBar.currentHeight + 10 : 36);

// The API stores gender lowercase ("male" | "female" | "other")
const GENDER_OPTIONS = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "other", label: "Other" },
];
const ACCENT = C.main;

function normalizeGender(value) {
  const v = typeof value === "string" ? value.trim().toLowerCase() : "";
  return GENDER_OPTIONS.some((g) => g.id === v) ? v : "";
}

export default function EditProfileScreen({ goBack }) {
  const { user, updateUser } = useAuth();
  const { isDark } = useTheme();

  // Start from the real profile — never pre-fill invented details that a Save would write back
  const [name, setName] = useState(user?.name || "");
  const [gender, setGender] = useState(normalizeGender(user?.gender));
  const [phone, setPhone] = useState(user?.phone || "");
  const email = user?.email || "";

  const [avatarUri, setAvatarUri] = useState(user?.avatarUrl || null);
  const [saving, setSaving] = useState(false);
  const [showGenderModal, setShowGenderModal] = useState(false);

  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const genderLabel = GENDER_OPTIONS.find((g) => g.id === gender)?.label || "Select";

  const handlePickAvatar = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert("Permission Needed", "Permission to access photo gallery is required.");
        return;
      }
      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!pickerResult.canceled && pickerResult.assets && pickerResult.assets.length > 0) {
        setAvatarUri(pickerResult.assets[0].uri);
      }
    } catch (err) {
      console.log("Error picking image:", err);
      Alert.alert("Couldn't open photos", "Please try again.");
    }
  };

  const handleSave = async () => {
    if (saving) return;
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, "");

    if (cleanName.length < 2 || cleanName.length > 50) {
      Alert.alert("Check your name", "Name must be 2–50 characters.");
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      Alert.alert("Check your phone number", "Please enter a valid phone number.");
      return;
    }

    setSaving(true);
    try {
      let uploadedAvatarUrl = user?.avatarUrl || null;
      if (avatarUri && avatarUri !== user?.avatarUrl && !avatarUri.startsWith("http")) {
        uploadedAvatarUrl = await authService.uploadAvatar(avatarUri);
      }

      const updates = { name: cleanName, phone: cleanPhone };
      if (gender) updates.gender = gender;
      if (uploadedAvatarUrl) updates.avatarUrl = uploadedAvatarUrl;
      const res = await authService.updateProfile(updates);
      const saved = res?.data?.user || {};

      updateUser({
        name: saved.name ?? cleanName,
        phone: saved.phone ?? cleanPhone,
        ...(gender ? { gender: saved.gender ?? gender } : {}),
        avatarUrl: saved.avatarUrl ?? uploadedAvatarUrl ?? avatarUri,
      });

      Alert.alert("Saved", "Your profile has been updated.");
      if (goBack) goBack();
    } catch (err) {
      Alert.alert("Couldn't save", err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (changingPassword) return;
    if (!currentPassword || !newPassword) {
      Alert.alert("Missing Fields", "Please enter your current and new password.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Weak Password", "New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "New password and confirmation do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordSection(false);
      Alert.alert("Password Updated", "Your password has been changed successfully.");
    } catch (err) {
      Alert.alert("Couldn't Change Password", err?.message || "Please check your current password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const getAvatarSource = () => {
    if (avatarUri) return { uri: avatarUri };
    if (gender === "female") return FEMALE_AVATAR_ASSET;
    return MALE_AVATAR_ASSET;
  };

  const styles = React.useMemo(() => getStyles(isDark), [isDark]);
  const helperColor = C.muted;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header Row with Close Button */}
        <View style={styles.topHeader}>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={goBack} style={styles.closeBtn} activeOpacity={0.7} disabled={saving}>
            <Ionicons name="close" size={24} color={isDark ? "#F5F3F4" : C.ink} />
          </TouchableOpacity>
        </View>

        {/* Avatar Area with "Change Avatar" */}
        <View style={styles.avatarRow}>
          <TouchableOpacity style={styles.avatarContainer} onPress={handlePickAvatar} activeOpacity={0.85}>
            <Image source={getAvatarSource()} style={styles.avatarImg} contentFit="cover" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePickAvatar} activeOpacity={0.7} style={styles.changeAvatarBtn}>
            <Text style={styles.changeAvatarText}>Change Avatar</Text>
          </TouchableOpacity>
        </View>

        {/* 1. Full Name */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Full name</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={setName}
              placeholder="Enter full name"
              placeholderTextColor={C.muted}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              maxLength={50}
            />
          </View>
        </View>

        {/* 2. Email — it's the sign-in identity, so it can't be edited here */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Email</Text>
          <View style={[styles.inputBox, { opacity: 0.6 }]}>
            <Text style={styles.selectText} numberOfLines={1}>{email || "—"}</Text>
            <Ionicons name="lock-closed-outline" size={15} color={C.muted} />
          </View>
          <Text style={{ fontSize: 12, color: helperColor, marginTop: 6 }}>
            Your email is used to sign in and can't be changed here.
          </Text>
        </View>

        {/* 3. Gender */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Gender</Text>
          <TouchableOpacity style={styles.inputBox} onPress={() => setShowGenderModal(true)} activeOpacity={0.8}>
            <Text style={styles.selectText}>{genderLabel}</Text>
            <Ionicons name="chevron-down" size={16} color={C.muted} />
          </TouchableOpacity>
        </View>

        {/* 4. Phone Number */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Phone number</Text>
          <View style={[styles.inputBox, { flex: 1 }]}>
            <TextInput
              style={styles.textInput}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="Phone number"
              placeholderTextColor={C.muted}
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={16}
            />
          </View>
        </View>

        <View style={{ height: 32 }} />

        {/* Save Button */}
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving} activeOpacity={0.88}>
          {saving ? (
            <ActivityIndicator color={C.textLight} size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Save</Text>
          )}
        </TouchableOpacity>

        {/* Change Password Section */}
        <View style={{ marginTop: 28 }}>
          <TouchableOpacity
            style={styles.passwordToggleBtn}
            onPress={() => setShowPasswordSection((prev) => !prev)}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="lock-closed-outline" size={17} color={C.main} />
              <Text style={styles.passwordToggleText}>Change Password</Text>
            </View>
            <Ionicons
              name={showPasswordSection ? "chevron-up" : "chevron-down"}
              size={18}
              color={C.muted}
            />
          </TouchableOpacity>

          {showPasswordSection && (
            <View style={styles.passwordCard}>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Current password</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.textInput}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    placeholder="Current password"
                    placeholderTextColor={C.muted}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>New password</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.textInput}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="At least 8 characters"
                    placeholderTextColor={C.muted}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm new password</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={styles.textInput}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="Repeat new password"
                    placeholderTextColor={C.muted}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, { marginTop: 4 }]}
                onPress={handleChangePassword}
                disabled={changingPassword}
                activeOpacity={0.88}
              >
                {changingPassword ? (
                  <ActivityIndicator color={C.textLight} size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Update Password</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Gender Picker Modal */}
      <Modal
        visible={showGenderModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowGenderModal(false)}
      >
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowGenderModal(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Gender</Text>
            {GENDER_OPTIONS.map((g) => {
              const isSelected = gender === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  style={styles.genderOption}
                  onPress={() => {
                    setGender(g.id);
                    setShowGenderModal(false);
                  }}
                >
                  <Text style={[styles.genderOptionText, isSelected && { color: ACCENT, fontFamily: "Oswald_700Bold" }]}>{g.label}</Text>
                  {isSelected && <Ionicons name="checkmark" size={18} color={ACCENT} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function getStyles(isDark) {
  const bg = isDark ? "#0A0A0A" : C.bg;
  const surface = isDark ? "#141414" : C.surface;
  const lifted = isDark ? "#1A1A1A" : C.lifted;
  const border = isDark ? "rgba(255,255,255,0.06)" : C.border;
  const ink = isDark ? "#F5F3F4" : C.ink;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: bg,
    },
    scrollContent: {
      paddingHorizontal: 24,
      paddingTop: TOP_INSET,
      paddingBottom: 60,
    },
    topHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    closeBtn: {
      padding: 6,
    },
    avatarRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 28,
    },
    avatarContainer: {
      width: 72,
      height: 72,
      borderRadius: 24,
      overflow: "hidden",
      backgroundColor: lifted,
      marginRight: 16,
    },
    avatarImg: {
      width: "100%",
      height: "100%",
    },
    changeAvatarBtn: {
      paddingVertical: 6,
    },
    changeAvatarText: {
      fontSize: 15,
      fontFamily: "Oswald_700Bold",
      color: C.main,
    },
    fieldGroup: {
      marginBottom: 20,
    },
    label: {
      fontSize: 13,
      fontFamily: "Oswald_600SemiBold",
      color: C.muted,
      marginBottom: 8,
    },
    inputBox: {
      height: 52,
      borderRadius: 14,
      backgroundColor: lifted,
      borderWidth: isDark ? 1 : 0,
      borderColor: border,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    textInput: {
      flex: 1,
      fontSize: 14.5,
      fontFamily: "DMSans_500Medium",
      color: ink,
    },
    selectText: {
      fontSize: 14.5,
      fontFamily: "DMSans_500Medium",
      color: ink,
    },
    saveBtn: {
      height: 54,
      borderRadius: 18,
      backgroundColor: C.main,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: C.main,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 4,
    },
    saveBtnText: {
      fontSize: 16,
      fontFamily: "Oswald_700Bold",
      color: C.textLight,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    modalContent: {
      width: "100%",
      backgroundColor: isDark ? "#1A1A1A" : C.surface,
      borderRadius: 20,
      padding: 20,
      borderWidth: isDark ? 1 : 0,
      borderColor: border,
    },
    modalTitle: {
      fontSize: 17,
      fontFamily: "Oswald_700Bold",
      color: ink,
      marginBottom: 16,
    },
    genderOption: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: border,
    },
    genderOptionText: {
      fontSize: 15,
      fontFamily: "DMSans_500Medium",
      color: ink,
    },
    passwordToggleBtn: {
      height: 50,
      borderRadius: 14,
      backgroundColor: lifted,
      borderWidth: isDark ? 1 : 0,
      borderColor: border,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    passwordToggleText: {
      fontSize: 14.5,
      fontFamily: "Oswald_600SemiBold",
      color: ink,
    },
    passwordCard: {
      marginTop: 14,
    },
  });
}
