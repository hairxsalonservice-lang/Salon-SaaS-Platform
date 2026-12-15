// src/services/authService.js
import { apiClient, setAuthToken, getAuthToken, getActiveApiBaseUrl } from "./apiClient";

export const authService = {
  login: async (email, password) => {
    const res = await apiClient.post("/auth/login", { email, password });
    if (res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
    }
    return res;
  },

  googleLogin: async (payload) => {
    const res = await apiClient.post("/auth/google", payload);
    if (res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
    }
    return res;
  },

  appleLogin: async (payload) => {
    const res = await apiClient.post("/auth/apple", payload);
    if (res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
    }
    return res;
  },

  register: async (name, email, password, phone, gender) => {
    const res = await apiClient.post("/auth/register", {
      name,
      email,
      password,
      phone,
      gender,
      role: "customer",
    });
    if (res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
    }
    return res;
  },

  getProfile: async () => {
    return await apiClient.get("/auth/me");
  },

  updateProfile: async (updates) => {
    return await apiClient.patch("/auth/me", updates);
  },

  refresh: async (refreshToken) => {
    return await apiClient.post("/auth/refresh", { refreshToken });
  },

  forgotPassword: async (email) => {
    return await apiClient.post("/auth/forgot-password", { email });
  },

  resetPassword: async (email, otp, newPassword) => {
    return await apiClient.post("/auth/reset-password", { email, otp, newPassword });
  },

  changePassword: async (currentPassword, newPassword) => {
    return await apiClient.post("/auth/change-password", { currentPassword, newPassword });
  },

  resendVerificationLink: async (email) => {
    return await apiClient.post("/auth/resend-verification", { email });
  },

  deleteAccount: async () => {
    return await apiClient.delete("/auth/delete-account");
  },

  logout: async () => {
    return await apiClient.post("/auth/logout");
  },

  uploadAvatar: async (uri) => {
    if (!uri || typeof uri !== "string") {
      throw new Error("Invalid image selected");
    }
    const token = getAuthToken();
    const baseUrl = getActiveApiBaseUrl();
    const isDataUri = uri.startsWith("data:");
    const rawExt = isDataUri
      ? uri.match(/^data:image\/([a-z0-9+]+);/i)?.[1]?.toLowerCase() || "jpeg"
      : uri.split("?")[0].split("/").pop()?.split(".").pop()?.toLowerCase() || "jpg";
    const allowedExt = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
    const mimeType = allowedExt[rawExt];
    if (!mimeType) {
      throw new Error("Only JPG, PNG, or WEBP images are supported");
    }
    const filename = isDataUri ? `avatar.${rawExt === "jpeg" ? "jpg" : rawExt}` : (uri.split("?")[0].split("/").pop() || "avatar.jpg");

    const formData = new FormData();
    formData.append("file", { uri, name: filename, type: mimeType });
    formData.append("category", "avatars");

    const res = await fetch(`${baseUrl}/upload/single?category=avatars`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "bypass-tunnel-reminder": "true",
        "ngrok-skip-browser-warning": "true",
      },
      body: formData,
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.message || "Failed to upload avatar");
    }
    return json.data?.url || json.data?.publicUrl || json.url;
  },
};
