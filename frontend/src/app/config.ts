const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000").trim();
const withoutTrailingSlash = rawBaseUrl.replace(/\/$/, "");

export const BACKEND_BASE_URL = withoutTrailingSlash.endsWith("/api")
  ? withoutTrailingSlash.slice(0, -4)
  : withoutTrailingSlash;

export const API_BASE_URL = `${BACKEND_BASE_URL}/api`;
export const CESIUM_STATIC_BASE_URL = "/cesiumStatic";
export const CESIUM_ION_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN?.trim() || "";
