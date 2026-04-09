import {
  GeographicTilingScheme,
  ImageryLayer,
  Ion,
  TileMapServiceImageryProvider,
  buildModuleUrl,
} from "cesium";

import { API_BASE_URL, BACKEND_BASE_URL, CESIUM_ION_TOKEN, CESIUM_STATIC_BASE_URL } from "../../app/config";
import type { Asset } from "../../app/types";


let isCesiumConfigured = false;


export function ensureCesiumConfigured() {
  if (isCesiumConfigured) {
    return;
  }

  window.CESIUM_BASE_URL = CESIUM_STATIC_BASE_URL;

  if (CESIUM_ION_TOKEN) {
    Ion.defaultAccessToken = CESIUM_ION_TOKEN;
  }

  isCesiumConfigured = true;
}


export async function createOfflineBaseLayer() {
  try {
    const provider = await TileMapServiceImageryProvider.fromUrl(
      buildModuleUrl("Assets/Textures/NaturalEarthII"),
      {
        fileExtension: "jpg",
        maximumLevel: 2,
        tilingScheme: new GeographicTilingScheme(),
      },
    );

    return new ImageryLayer(provider, {
      alpha: 0.96,
      brightness: 1.04,
      contrast: 1.08,
    });
  } catch (error) {
    console.warn("Failed to create offline base layer.", error);
    return null;
  }
}


export function toAbsoluteAssetUrl(filePath: string) {
  if (/^https?:\/\//i.test(filePath)) {
    return filePath;
  }

  if (filePath.startsWith("/")) {
    return new URL(filePath, `${BACKEND_BASE_URL}/`).toString();
  }

  return new URL(`/${filePath}`, `${BACKEND_BASE_URL}/`).toString();
}


function isLocalFilesystemPath(filePath: string) {
  const normalized = filePath.trim();
  return /^[a-zA-Z]:/.test(normalized) || normalized.startsWith("\\");
}


export function toRuntimeAssetUrl(asset: Asset) {
  if (isLocalFilesystemPath(asset.file_path)) {
    if (asset.type === "3dtiles") {
      return `${API_BASE_URL}/assets/${asset.id}/content/tileset.json`;
    }
    return `${API_BASE_URL}/assets/${asset.id}/content`;
  }

  return toAbsoluteAssetUrl(asset.file_path);
}


export function findAssetPosition(asset: Asset) {
  const description = asset.description || "";
  const coordinatePattern =
    /(?:lon|lng|longitude)\s*[:=]\s*(-?\d+(?:\.\d+)?).*(?:lat|latitude)\s*[:=]\s*(-?\d+(?:\.\d+)?)(?:.*(?:height|alt|elevation)\s*[:=]\s*(-?\d+(?:\.\d+)?))?/i;
  const matches = description.match(coordinatePattern);

  if (matches) {
    return {
      longitude: Number(matches[1]),
      latitude: Number(matches[2]),
      height: Number(matches[3] ?? 200),
    };
  }

  const fallbackPositions: Record<Asset["type"], { longitude: number; latitude: number; height: number }> = {
    terrain: { longitude: 121.4737, latitude: 31.2304, height: 4500 },
    imagery: { longitude: 121.4737, latitude: 31.2304, height: 3500 },
    "3dtiles": { longitude: 121.491, latitude: 31.233, height: 650 },
    model: { longitude: 121.489, latitude: 31.229, height: 180 },
  };

  return fallbackPositions[asset.type];
}
