import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Platform,
  Animated,
  Easing,
  Dimensions,
  LogBox,
} from "react-native";
import { NavigationContainer, createNavigationContainerRef, getPathFromState } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { C, S, FS, FW, R } from "../theme";
import { PLATFORM_ANIMATION, isIOS } from "../theme/platform";
import { useTheme } from "../context/ThemeContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import HomeScreen from "../screen/homeScreen";
import ExploreScreen from "../screen/ExploreScreen";
import SalonDetailScreen from "../screen/SalonDetailScreen";
import BookingScreen from "../screen/BookingScreen";
import BookingsScreen from "../screen/BookingsScreen";
import LoginScreen from "../screen/LoginScreen";
import RegisterScreen from "../screen/RegisterScreen";
import ProfileScreen from "../screen/ProfileScreen";
import EditProfileScreen from "../screen/EditProfileScreen";
import SavedAddressesScreen from "../screen/SavedAddressesScreen";
import SupportScreen from "../screen/SupportScreen";
import AllSalonsScreen from "../screen/AllSalonsScreen";
import NotificationCenterScreen from "../screen/NotificationCenterScreen";
import SavedSalonsScreen from "../screen/SavedSalonsScreen";
import BannerDetailScreen from "../screen/BannerDetailScreen";
import LegalScreen from "../screen/LegalScreen";
import AboutScreen from "../screen/AboutScreen";
import AppearanceScreen from "../screen/AppearanceScreen";
import ShopScreen from "../screen/ShopScreen";
import MapScreen from "../screen/MapScreen";
import OnboardingScreen from "../screen/OnboardingScreen";
import InviteFriendsScreen from "../screen/InviteFriendsScreen";
import SplashScreen from "../screen/SplashScreen";
import CategoryDetailScreen from "../screen/CategoryDetailScreen";
import AndroidExpandingTabBar from "../components/AndroidExpandingTabBar";
import { FavoritesProvider } from "../context/FavoritesContext";
import { storage } from "../services/storage";
import { notificationService } from "../services/notificationService";
import {
  buildBookingParamsFromNotificationData,
  isBookingReminder,
} from "../services/notificationNavigation";

LogBox.ignoreLogs([
  "setLayoutAnimationEnabledExperimental",
  "no-op in the New Architecture",
  "expo-notifications",
  "Android Push notifications",
]);

const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

// The salon object is passed between screens for an instant first paint, but it
// shouldn't be serialized into the browser URL. Only its id belongs in the link.
const stripSalonParams = (state) => {
  if (!state?.routes) return state;
  return {
    ...state,
    routes: state.routes.map((route) => {
      const nextRoute = route.state
        ? { ...route, state: stripSalonParams(route.state) }
        : route;
      if (route.name !== "SalonDetail" || !route.params) return nextRoute;

      const { salon, ...params } = route.params;
      const salonId = params.salonId || salon?._id || salon?.id;
      return { ...nextRoute, params: salonId ? { ...params, salonId } : params };
    }),
  };
};

// Opening a shared salon link lands directly on that salon, with an optional branch preselected.
const linking = {
  prefixes: ["hairx://", process.env.EXPO_PUBLIC_SHARE_BASE_URL || "https://hairxsalon.com"],
  config: {
    initialRouteName: "MainTabs",
    screens: {
      MainTabs: "",
      SalonDetail: "salon/:salonId?",
    },
  },
  getPathFromState: (state, config) => getPathFromState(stripSalonParams(state), config),
};

const TABS = [
  { id: "Home", label: "Home", iconActive: "home", iconInactive: "home-outline" },
  { id: "Bookings", label: "Bookings", iconActive: "calendar", iconInactive: "calendar-outline" },
  { id: "Map", label: "Map", iconActive: "location", iconInactive: "location-outline" },
  { id: "Shop", label: "Shop", iconActive: "bag-handle", iconInactive: "bag-handle-outline" },
  { id: "Profile", label: "Profile", iconActive: "person", iconInactive: "person-outline" },
];

const TAB_ORDER = ["Home", "Bookings", "Map", "Shop", "Profile"];
const { width: SCREEN_WIDTH } = Dimensions.get("window");

const MainTabsScreen = React.memo(function MainTabsScreen({
  slideAnim,
  navigate,
  handleScroll,
  tabParams,
  currentTab,
  renderTabBar,
}) {
  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      <Animated.View
        style={{
          flex: 1,
          flexDirection: "row",
          width: SCREEN_WIDTH * TAB_ORDER.length,
          transform: [{ translateX: slideAnim }],
        }}
      >
        <View style={{ width: SCREEN_WIDTH }}>
          <HomeScreen navigate={navigate} onScroll={handleScroll} />
        </View>
        <View style={{ width: SCREEN_WIDTH }}>
          <BookingsScreen
            navigate={navigate}
            onScroll={handleScroll}
          />
        </View>
        <View style={{ width: SCREEN_WIDTH }}>
          <MapScreen
            navigate={navigate}
            onScroll={handleScroll}
            isActive={currentTab === "Map"}
          />
        </View>
        <View style={{ width: SCREEN_WIDTH }}>
          <ShopScreen navigate={navigate} onScroll={handleScroll} />
        </View>
        <View style={{ width: SCREEN_WIDTH }}>
          <ProfileScreen navigate={navigate} onScroll={handleScroll} />
        </View>
      </Animated.View>
      {renderTabBar()}
    </View>
  );
});

export default function AppNavigator() {
  const styles = getStyles();
  const { theme, isDark } = useTheme();
  const [currentTab, setCurrentTab] = useState("Home");
  const [tabParams, setTabParams] = useState({});
  const [hasOnboarded, setHasOnboarded] = useState(null);
  const [showSplash, setShowSplash] = useState(true);

  // iOS Bottom Bar Squeeze Animation
  const squeezeAnim = useRef(new Animated.Value(0)).current;
  const lastY = useRef(0);

  // Instagram-style sliding tab content
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Sliding indicator under the active tab icon (iOS bar)
  const [tabRowWidth, setTabRowWidth] = useState(0);
  const indicatorAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const checkOnboarding = async () => {
      try {
        const val = await storage.getItem("@salon_app_has_onboarded");
        const token = await storage.getItem("@salon_app_token");
        if (val === "true" || !!token) {
          setHasOnboarded(true);
          if (val !== "true") {
            await storage.setItem("@salon_app_has_onboarded", "true");
          }
        } else {
          setHasOnboarded(false);
        }
      } catch (e) {
        setHasOnboarded(false);
      }
    };
    checkOnboarding();
  }, []);

  // Tapping a push → open the related screen. Booking reminders reopen the
  // booking screen on the slot that was being held.
  const pendingNotificationRef = useRef(null);

  const handleNotificationData = useCallback((data) => {
    if (!data) return;

    if (isBookingReminder(data)) {
      const params = buildBookingParamsFromNotificationData(data);
      if (!params) return;
      if (!navigationRef.isReady()) {
        pendingNotificationRef.current = data;
        return;
      }
      navigationRef.navigate("Booking", params);
      return;
    }

    if (data?.type === "appointment.status" || data?.appointmentId) {
      setCurrentTab("Bookings");
      if (navigationRef.isReady()) {
        navigationRef.navigate("MainTabs");
      }
    }
  }, []);

  useEffect(() => {
    notificationService.initAndroidChannel();
    let cancelled = false;
    const unsubscribe = notificationService.onNotificationTap(handleNotificationData);

    notificationService.getInitialNotificationData().then((data) => {
      if (!cancelled && data) handleNotificationData(data);
    });

    return () => {
      cancelled = true;
      if (typeof unsubscribe === "function") {
        try {
          unsubscribe();
        } catch (e) { }
      }
    };
  }, [handleNotificationData]);

  const handleNavigationReady = useCallback(() => {
    const pending = pendingNotificationRef.current;
    if (!pending) return;
    pendingNotificationRef.current = null;
    handleNotificationData(pending);
  }, [handleNotificationData]);

  // Slide the screen content whenever the active tab changes
  useEffect(() => {
    const index = TAB_ORDER.indexOf(currentTab);
    Animated.timing(slideAnim, {
      toValue: -index * SCREEN_WIDTH,
      duration: 240,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [currentTab]);

  // Slide the little indicator under the active tab icon (iOS)
  useEffect(() => {
    if (!tabRowWidth) return;
    const index = TAB_ORDER.indexOf(currentTab);
    const segment = tabRowWidth / TABS.length;
    Animated.timing(indicatorAnim, {
      toValue: segment * index,
      duration: 220,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [currentTab, tabRowWidth]);

  const tabBarHiddenRef = useRef(false);
  const scrollAnchorY = useRef(0);
  const scrollDirRef = useRef(0);
  const scrollIdleTimerRef = useRef(null);

  const clearIdleRevealTimer = useCallback(() => {
    if (scrollIdleTimerRef.current) {
      clearTimeout(scrollIdleTimerRef.current);
      scrollIdleTimerRef.current = null;
    }
  }, []);

  const showTabBar = useCallback(() => {
    clearIdleRevealTimer();
    if (!tabBarHiddenRef.current) return;
    tabBarHiddenRef.current = false;
    Animated.timing(squeezeAnim, {
      toValue: 0,
      duration: 460,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    }).start();
  }, [clearIdleRevealTimer, squeezeAnim]);

  const hideTabBar = useCallback(() => {
    if (tabBarHiddenRef.current) return;
    tabBarHiddenRef.current = true;
    Animated.timing(squeezeAnim, {
      toValue: 1,
      duration: 480,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    }).start();
  }, [squeezeAnim]);

  useEffect(() => {
    return () => clearIdleRevealTimer();
  }, [clearIdleRevealTimer]);

  const handleScroll = useCallback((event) => {
    const y = Math.max(0, event.nativeEvent?.contentOffset?.y || 0);
    const step = y - lastY.current;
    lastY.current = y;

    clearIdleRevealTimer();

    if (y <= 16) {
      scrollAnchorY.current = y;
      scrollDirRef.current = 0;
      showTabBar();
      return;
    }

    // Reset anchor when scroll direction reverses so gentle drags feel responsive
    if (step > 0 && scrollDirRef.current <= 0) {
      scrollDirRef.current = 1;
      scrollAnchorY.current = y;
    } else if (step < 0 && scrollDirRef.current >= 0) {
      scrollDirRef.current = -1;
      scrollAnchorY.current = y;
    }

    const travel = y - scrollAnchorY.current;

    if (y > 40 && travel > 18) {
      hideTabBar();
    } else if (travel < -14) {
      showTabBar();
    }

    // If the user stops scrolling for more than 1000ms, smoothly show the bottom bar again
    if (tabBarHiddenRef.current) {
      scrollIdleTimerRef.current = setTimeout(() => {
        showTabBar();
      }, 1000);
    }
  }, [clearIdleRevealTimer, hideTabBar, showTabBar]);

  const navigate = useCallback((screenName, params = {}) => {
    clearIdleRevealTimer();
    tabBarHiddenRef.current = false;
    scrollDirRef.current = 0;
    scrollAnchorY.current = 0;
    squeezeAnim.setValue(0);
    const targetTab = screenName;
    if (TAB_ORDER.includes(screenName) || screenName === "MainTabs") {
      if (TAB_ORDER.includes(screenName)) {
        setCurrentTab(screenName);
        setTabParams((prev) => ({ ...prev, [targetTab]: params }));
      }
      if (navigationRef.isReady()) {
        const currentRoute = navigationRef.getCurrentRoute()?.name;
        if (
          currentRoute === "Login" ||
          currentRoute === "Register" ||
          currentRoute === "Onboarding"
        ) {
          navigationRef.reset({
            index: 0,
            routes: [{ name: "MainTabs" }],
          });
        } else {
          navigationRef.navigate("MainTabs");
        }
      }
    } else {
      if (navigationRef.isReady()) {
        if (screenName === "Login" && params?.hideBack) {
          navigationRef.reset({
            index: 0,
            routes: [{ name: "Login", params }],
          });
        } else {
          navigationRef.navigate(screenName, params);
        }
      }
    }
  }, [squeezeAnim]);

  const goBack = useCallback(() => {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
    } else if (navigationRef.isReady()) {
      navigationRef.navigate("MainTabs");
    }
  }, []);

  const isIos = Platform.OS === "ios";
  const insets = useSafeAreaInsets();
  const iosBottomPosition = Math.max(insets.bottom, 12) + 8;

  const scale = squeezeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.95],
  });

  const translateY = squeezeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 5],
  });

  const barOpacity = squeezeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.92],
  });

  const renderTabBar = useCallback(() => {
    if (hasOnboarded === false || showSplash) return null;
    return (
      <AndroidExpandingTabBar
        tabs={TABS}
        currentTab={currentTab}
        onSelectTab={(tabId) => navigate(tabId)}
        hideAnim={squeezeAnim}
      />
    );
  }, [hasOnboarded, showSplash, currentTab, navigate, squeezeAnim]);

  const renderMainTabs = useCallback(
    () => (
      <MainTabsScreen
        slideAnim={slideAnim}
        navigate={navigate}
        handleScroll={handleScroll}
        tabParams={tabParams}
        currentTab={currentTab}
        renderTabBar={renderTabBar}
      />
    ),
    [slideAnim, navigate, handleScroll, tabParams, currentTab, renderTabBar]
  );

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (hasOnboarded === null) {
    return null;
  }

  const initialRouteName = hasOnboarded === false ? "Onboarding" : "MainTabs";

  return (
    <FavoritesProvider>
      <View style={[styles.container, { backgroundColor: theme.canvas }]}>
        <StatusBar barStyle={theme.statusBar} backgroundColor={theme.canvas} />
        <NavigationContainer ref={navigationRef} linking={linking} onReady={handleNavigationReady}>
          <Stack.Navigator
            initialRouteName={initialRouteName}
            screenOptions={{
              headerShown: false,
              animation: PLATFORM_ANIMATION.screenPush,
              gestureEnabled: true,
              fullScreenGestureEnabled: isIOS,
              animationDuration: PLATFORM_ANIMATION.duration,
              contentStyle: { backgroundColor: theme.canvas },
            }}
          >
            <Stack.Screen name="MainTabs">{renderMainTabs}</Stack.Screen>
            <Stack.Screen name="Explore">
              {({ route }) => (
                <ExploreScreen
                  goBack={goBack}
                  navigate={navigate}
                  routeParams={route.params}
                  onScroll={handleScroll}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="CategoryDetail">
              {({ route }) => (
                <CategoryDetailScreen
                  goBack={goBack}
                  navigate={navigate}
                  routeParams={route.params}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Onboarding">
              {({ navigation, route }) => (
                <OnboardingScreen
                  onFinish={async () => {
                    if (route.params?.fromProfile) {
                      goBack();
                      return;
                    }
                    setHasOnboarded(true);
                    await storage.setItem("@salon_app_has_onboarded", "true");
                    setCurrentTab("Home");
                    navigation.reset({
                      index: 0,
                      routes: [{ name: "Login", params: { hideBack: true } }],
                    });
                  }}
                  navigate={(name, params) => navigate(name, params)}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="SalonDetail">
              {({ route }) => (
                <SalonDetailScreen
                  salon={route.params?.salon}
                  initialSalonId={route.params?.salonId}
                  initialBranchId={route.params?.branchId}
                  goBack={goBack}
                  navigate={navigate}
                  onScroll={handleScroll}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Booking">
              {({ route }) => (
                <BookingScreen
                  salon={route.params?.salon}
                  branch={route.params?.branch}
                  service={route.params?.service}
                  selectedServices={route.params?.selectedServices}
                  initialSlot={route.params?.initialSlot}
                  initialDate={route.params?.initialDate}
                  initialStaff={route.params?.initialStaff}
                  trackIntentOnMount={route.params?.trackIntentOnMount}
                  goBack={goBack}
                  navigate={navigate}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Login">
              {({ route }) => (
                <LoginScreen
                  navigate={navigate}
                  goBack={goBack}
                  routeParams={route.params}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Register">
              {({ route }) => (
                <RegisterScreen
                  navigate={navigate}
                  goBack={goBack}
                  routeParams={route.params}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="EditProfile">
              {() => <EditProfileScreen goBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="SavedAddresses">
              {() => <SavedAddressesScreen goBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="Support">
              {() => <SupportScreen goBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="AllSalons">
              {({ route }) => (
                <AllSalonsScreen
                  goBack={goBack}
                  navigate={navigate}
                  routeParams={route.params}
                  onScroll={handleScroll}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="NotificationCenter">
              {() => <NotificationCenterScreen onBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="SavedSalons">
              {() => <SavedSalonsScreen onBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="BannerDetail">
              {({ route }) => (
                <BannerDetailScreen
                  onBack={goBack}
                  navigate={navigate}
                  routeParams={route.params}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="Legal">
              {({ route }) => (
                <LegalScreen
                  goBack={goBack}
                  navigate={navigate}
                  routeParams={route.params}
                  onScroll={handleScroll}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="About">
              {() => <AboutScreen goBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="Appearance">
              {() => <AppearanceScreen goBack={goBack} />}
            </Stack.Screen>
            <Stack.Screen name="InviteFriends">
              {() => <InviteFriendsScreen goBack={goBack} navigate={navigate} />}
            </Stack.Screen>
            <Stack.Screen name="Shop">
              {() => <ShopScreen navigate={navigate} onScroll={handleScroll} />}
            </Stack.Screen>
            <Stack.Screen name="Bookings">
              {() => <BookingsScreen onBack={goBack} navigate={navigate} onScroll={handleScroll} />}
            </Stack.Screen>
          </Stack.Navigator>
        </NavigationContainer>
      </View>
    </FavoritesProvider>
  );
}

function getStyles() {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.bg,
    },
    content: {
      flex: 1,
    },
    iosTabBarContainer: {
      position: "absolute",
      bottom: 24,
      left: 16,
      right: 16,
      height: 58,
      borderRadius: R.pill,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      overflow: "hidden",
    },
    iosTabRow: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-around",
      paddingHorizontal: 12,
    },
    tabIndicator: {
      position: "absolute",
      top: 0,
      left: 0,
      height: 3,
      borderRadius: 2,
    },
    iosTabItem: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 4,
    },
    iosTabLabel: {
      fontSize: 10,
      fontFamily: "DMSans_500Medium",
      color: C.muted,
      marginTop: 2,
    },
    iosTabLabelSelected: {
      color: C.main,
      fontFamily: "Oswald_600SemiBold",
    },
  });
}
