// src/screen/SupportScreen.jsx
import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  LayoutAnimation,
  Platform,
  StatusBar,
  UIManager,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { C, FF } from "../theme";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const TOP_INSET = Platform.OS === "ios" ? 52 : (StatusBar.currentHeight ? StatusBar.currentHeight + 10 : 36);

const FAQS_DATA = [
  {
    id: "f1",
    question: "What is HairX?",
    answer: "HairX connects you with verified salons, stylists, and grooming studios near you so you can compare services, apply salon offers, and book time slots in seconds.",
  },
  {
    id: "f2",
    question: "How do payments and pricing work?",
    answer: "All bookings on HairX are Pay at Salon — you pay directly at the salon after your service. Any eligible salon offers or promo codes you apply during booking are reflected in your booking summary.",
  },
  {
    id: "f3",
    question: "Can I reschedule or cancel my appointment?",
    answer: "Yes. Open the Bookings tab, select your upcoming appointment, and choose Reschedule or Cancel anytime before your scheduled slot.",
  },
  {
    id: "f4",
    question: "Where are partner salons located?",
    answer: "You can browse salons in your selected city from the Home, Explore, or Map screens, or switch your city anytime using the location selector.",
  },
  {
    id: "f5",
    question: "Do I need an appointment or can I walk in?",
    answer: "Booking through HairX guarantees your preferred stylist and time slot without waiting. Walk-in availability depends on each salon's live schedule.",
  },
];

export default function SupportScreen({ goBack }) {
  const { isDark } = useTheme();
  const [expandedId, setExpandedId] = useState("f2"); // Default expanded "How much does this cost?" matching reference mockup

  const toggleAccordion = (id) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId(expandedId === id ? null : id);
  };

  const styles = getStyles(isDark);

  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* Header Bar */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>FAQs</Text>
        <TouchableOpacity onPress={goBack} style={styles.closeBtn} activeOpacity={0.7}>
          <Ionicons name="close" size={22} color={C.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.faqList}>
          {FAQS_DATA.map((item) => {
            const isExpanded = expandedId === item.id;
            return (
              <View key={item.id} style={styles.faqRow}>
                <TouchableOpacity
                  style={styles.faqQuestionRow}
                  onPress={() => toggleAccordion(item.id)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.faqQuestionText}>{item.question}</Text>
                  <Ionicons
                    name={isExpanded ? "remove" : "add"}
                    size={20}
                    color={isExpanded ? (C.muted) : (C.muted)}
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.answerContainer}>
                    <Text style={styles.answerText}>{item.answer}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.contactCard}>
          <Text style={styles.contactTitle}>Still need help?</Text>
          <Text style={styles.contactSub}>
            Reach out to our customer support team for booking or account assistance.
          </Text>
          <View style={styles.contactActions}>
            <TouchableOpacity
              style={styles.contactBtnPrimary}
              onPress={() => Linking.openURL("mailto:support@hairxsalon.com?subject=HairX%20Support%20Request").catch(() => {})}
              activeOpacity={0.85}
            >
              <Ionicons name="mail-outline" size={16} color={C.textLight} style={{ marginRight: 6 }} />
              <Text style={styles.contactBtnPrimaryText}>Email Support</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.contactBtnSecondary}
              onPress={() => Linking.openURL("https://hairxsalon.com").catch(() => {})}
              activeOpacity={0.85}
            >
              <Ionicons name="globe-outline" size={16} color={C.ink} style={{ marginRight: 6 }} />
              <Text style={styles.contactBtnSecondaryText}>Website</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function getStyles(isDark) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.bg,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: TOP_INSET,
      paddingHorizontal: 24,
      paddingBottom: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.border,
    },
    headerTitle: {
      fontFamily: FF.displayBold,
      fontSize: 22,
      color: C.ink,
      letterSpacing: 0.2,
    },
    closeBtn: {
      padding: 4,
    },
    scrollContent: {
      paddingHorizontal: 24,
      paddingTop: 8,
      paddingBottom: 40,
    },
    faqList: {
      flexDirection: "column",
    },
    faqRow: {
      paddingVertical: 18,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.border,
    },
    faqQuestionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    faqQuestionText: {
      flex: 1,
      fontSize: 15,
      fontFamily: "Oswald_700Bold",
      color: C.ink,
      marginRight: 16,
      lineHeight: 21,
    },
    answerContainer: {
      paddingTop: 12,
      paddingBottom: 4,
    },
    answerText: {
      fontSize: 13.5,
      fontFamily: "DMSans_400Regular",
      color: C.muted,
      lineHeight: 20,
    },
    contactCard: {
      marginTop: 24,
      padding: 18,
      borderRadius: 16,
      backgroundColor: isDark ? "#181822" : C.surface || "#F7F6FA",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
    },
    contactTitle: {
      fontSize: 16,
      fontFamily: "Oswald_700Bold",
      color: C.ink,
      marginBottom: 4,
    },
    contactSub: {
      fontSize: 13,
      fontFamily: "DMSans_400Regular",
      color: C.muted,
      lineHeight: 19,
      marginBottom: 14,
    },
    contactActions: {
      flexDirection: "row",
      gap: 10,
    },
    contactBtnPrimary: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.main,
      paddingVertical: 12,
      borderRadius: 12,
    },
    contactBtnPrimaryText: {
      fontSize: 14,
      fontFamily: "Oswald_600SemiBold",
      color: C.textLight,
    },
    contactBtnSecondary: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
    },
    contactBtnSecondaryText: {
      fontSize: 14,
      fontFamily: "Oswald_600SemiBold",
      color: C.ink,
    },
  });
}
