import Constants, { ExecutionEnvironment } from "expo-constants";

const DEFAULT_WEB_CLIENT_ID = "23232568516-arksroglu4uhc0ogqm94uh3e6cbln9lv.apps.googleusercontent.com";
const DEFAULT_ANDROID_CLIENT_ID = "23232568516-744mk3m6va3up35md674td07vdqseqnh.apps.googleusercontent.com";

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || DEFAULT_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || DEFAULT_ANDROID_CLIENT_ID;

const isGoogleConfigured = Boolean(webClientId || iosClientId || androidClientId);

const isExpoGo =
  Constants?.executionEnvironment === ExecutionEnvironment?.StoreClient ||
  Constants?.appOwnership === "expo";

let GoogleSignin = null;
let isGoogleSdkAvailable = false;

if (!isExpoGo) {
  try {
    const GoogleModule = require("@react-native-google-signin/google-signin");
    GoogleSignin = GoogleModule.GoogleSignin;
    if (GoogleSignin && typeof GoogleSignin.configure === "function") {
      GoogleSignin.configure({
        webClientId,
        offlineAccess: false,
      });
      isGoogleSdkAvailable = true;
    }
  } catch (err) {
    console.log("[GoogleSignin Native Module]", err?.message || err);
    isGoogleSdkAvailable = false;
  }
}

export async function signInWithGoogleDirect(loginWithGoogle) {
  if (!isGoogleSdkAvailable) {
    return {
      success: false,
      error: isExpoGo
        ? "Google Sign-In requires a development build (npx expo run:android / run:ios) and is not supported in Expo Go."
        : "Google Sign-In native module is not registered in this binary. Please rebuild the app.",
    };
  }

  if (!isGoogleConfigured) {
    return {
      success: false,
      error: "Google sign-in is not configured yet. Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.",
    };
  }

  try {
    await GoogleSignin.hasPlayServices();
    const userInfo = await GoogleSignin.signIn();
    const idToken = userInfo?.data?.idToken || userInfo?.idToken;

    if (!idToken) {
      return {
        success: false,
        error: "Google sign-in completed, but no ID token was received.",
      };
    }

    const res = await loginWithGoogle({ idToken });
    if (res?.success) {
      return { success: true, ...res };
    }
    return { success: false, error: res?.error || "Backend authentication failed." };
  } catch (err) {
    if (err?.code === "SIGN_IN_CANCELLED" || err?.message?.includes("CANCELLED")) {
      return { success: false, cancelled: true };
    }
    return {
      success: false,
      error: "Google sign-in failed: " + (err?.message || "Unknown error"),
    };
  }
}
