import { Share, Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

const isExpoGo =
  Constants?.executionEnvironment === ExecutionEnvironment?.StoreClient ||
  Constants?.appOwnership === "expo";

let RNShare = null;
if (!isExpoGo) {
  try {
    RNShare = require("react-native-share").default || require("react-native-share");
  } catch (e) {
    RNShare = null;
  }
}

const MIME_BY_EXTENSION = {
  gif: "image/gif",
  heic: "image/heic",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function getImageFormat(url) {
  const cleanUrl = String(url || "").split("#")[0];
  const [pathname, queryString] = cleanUrl.split("?");

  // 1. Try extension from path
  const extension = pathname.split(".").pop()?.toLowerCase();
  if (extension && MIME_BY_EXTENSION[extension]) {
    return { extension, mimeType: MIME_BY_EXTENSION[extension] };
  }

  // 2. Try query parameter (e.g. format=webp, fm=jpg)
  const formatMatch = queryString?.match(/(?:format|fm)=([a-z0-9]+)/i);
  if (formatMatch && MIME_BY_EXTENSION[formatMatch[1].toLowerCase()]) {
    const ext = formatMatch[1].toLowerCase();
    return { extension: ext, mimeType: MIME_BY_EXTENSION[ext] };
  }

  return { extension: "jpg", mimeType: "image/jpeg" };
}

async function resolveImageFile(imageUrl) {
  if (!imageUrl) return null;

  // Already a local file
  if (imageUrl.startsWith("file://")) {
    const { mimeType } = getImageFormat(imageUrl);
    return { uri: imageUrl, mimeType, file: new File(imageUrl) };
  }

  // Remote URL: download to temporary cache using Expo FileSystem v58 API
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    const { extension, mimeType } = getImageFormat(imageUrl);
    const targetFile = new File(Paths.cache, `salon-share-${Date.now()}.${extension}`);
    const downloaded = await File.downloadFileAsync(imageUrl, targetFile, { idempotent: true });
    return { uri: downloaded.uri, mimeType, file: downloaded };
  }

  return null;
}

export async function shareSalon({ title, message, url, imageUrl }) {
  let downloadedImage = null;
  let lastError = null;

  if (imageUrl) {
    try {
      downloadedImage = await resolveImageFile(imageUrl);
    } catch (err) {
      console.log("Image download for share failed:", err?.message);
    }
  }

  // 1. Full rich share via RNShare (Image + Text together) in custom builds
  if (downloadedImage && RNShare) {
    try {
      const base64 = await downloadedImage.file.base64();
      await RNShare.open({
        title,
        message,
        url: `data:${downloadedImage.mimeType};base64,${base64}`,
        type: downloadedImage.mimeType,
        failOnCancel: false,
      });
      return;
    } catch (error) {
      if (error?.message === "User did not share") return;
      lastError = error;
      console.log("RNShare failed, proceeding to fallback:", error?.message);
    }
  }

  const sharePayload = message || (url ? `${title ? `${title}\n` : ""}${url}` : title);

  // 2. iOS (including Expo Go): Share.share supports both local file URL (image) + text message together
  if (Platform.OS === "ios" && downloadedImage) {
    try {
      await Share.share(
        {
          title,
          message: sharePayload,
          url: downloadedImage.uri,
        },
        { dialogTitle: title }
      );
      return;
    } catch (error) {
      if (error?.name === "AbortError" || error?.message === "User did not share") return;
      lastError = error;
      console.log("iOS image+text share failed:", error?.message);
    }
  }

  // 3. Android (Expo Go) or fallback: share the image file via expo-sharing
  if (downloadedImage) {
    try {
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(downloadedImage.uri, {
          dialogTitle: title,
          mimeType: downloadedImage.mimeType,
        });
        return;
      }
    } catch (error) {
      lastError = error;
      console.log("expo-sharing failed:", error?.message);
    }
  }

  // 4. Text-only fallback
  if (sharePayload) {
    try {
      await Share.share({ title, message: sharePayload }, { dialogTitle: title });
      return;
    } catch (error) {
      if (error?.name === "AbortError" || error?.message === "User did not share") return;
      lastError = error;
      console.log("Text share failed:", error?.message);
    }
  }

  if (lastError) {
    throw lastError;
  }
}
