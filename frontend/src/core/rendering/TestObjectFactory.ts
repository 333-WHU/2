import { Cartesian3, Math as CesiumMath } from "cesium";

import type { Asset } from "../../app/types";
import type { ProxyObjectKind, RenderProxyObject } from "./types";


function createSeed(assets: Asset[]) {
  if (!assets.length) {
    return 17;
  }

  return assets.reduce((seed, asset) => seed * 31 + asset.id * 7 + asset.type.length, 17);
}


function randomFromSeed(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}


function typeToId(type: Asset["type"]) {
  switch (type) {
    case "terrain":
      return 0;
    case "imagery":
      return 1;
    case "3dtiles":
      return 2;
    case "model":
      return 3;
    default:
      return 0;
  }
}


function typeToProxyKind(type: Asset["type"], index: number): ProxyObjectKind {
  if (type === "3dtiles") {
    return index % 3 === 0 ? "tile-proxy" : "building-instance";
  }

  if (type === "model") {
    return "mesh-instance";
  }

  if (type === "terrain") {
    return "bbox-proxy";
  }

  return index % 2 === 0 ? "bbox-proxy" : "tile-proxy";
}


function assetImportanceToWeight(asset: Asset) {
  switch (asset.importance_level) {
    case "critical":
      return 0.95;
    case "high":
      return 0.72;
    case "medium":
      return 0.48;
    case "low":
    default:
      return 0.24;
  }
}


function createLodParams(type: Asset["type"], importance: number, radius: number) {
  if (type === "3dtiles") {
    return {
      nearDistance: 1800 + radius * 12,
      midDistance: 4200 + radius * 20 + importance * 320,
      screenSpaceErrorBias: 1.1 + importance * 0.45,
    };
  }

  if (type === "model") {
    return {
      nearDistance: 1400 + radius * 16,
      midDistance: 3400 + radius * 24 + importance * 220,
      screenSpaceErrorBias: 1 + importance * 0.3,
    };
  }

  return {
    nearDistance: 1100 + radius * 10,
    midDistance: 2800 + radius * 18 + importance * 180,
    screenSpaceErrorBias: 0.85 + importance * 0.25,
  };
}


export function buildTestObjectSet(assets: Asset[]) {
  const selectedAssets = assets.length > 0 ? assets : [
    {
      id: 0,
      name: "Synthetic Probe Set",
      type: "model",
      file_path: "",
      description: "Synthetic objects used when no backend asset is selected.",
      importance_level: "medium",
      original_filename: "",
      content_type: "",
      file_size: 0,
      enabled: true,
      visible_by_default: true,
      scene_ids: [],
      scene_names: [],
      scene_count: 0,
      created_at: "",
      updated_at: "",
    } satisfies Asset,
  ];

  const seed = createSeed(selectedAssets);
  const random = randomFromSeed(seed);
  const objects: RenderProxyObject[] = [];
  const perAssetCount = Math.min(2800, 900 + selectedAssets.length * 420);
  const centerLon = 121.4737;
  const centerLat = 31.2304;

  selectedAssets.forEach((asset, assetIndex) => {
    const assetAngle = (assetIndex / selectedAssets.length) * Math.PI * 2;
    const assetLonOffset = Math.cos(assetAngle) * 0.018;
    const assetLatOffset = Math.sin(assetAngle) * 0.018;
    const importanceBase = assetImportanceToWeight(asset);

    for (let index = 0; index < perAssetCount; index += 1) {
      const ring = index / perAssetCount;
      const radial = 0.006 + ring * 0.03;
      const theta = assetAngle + random() * Math.PI * 2;
      const lon = centerLon + assetLonOffset + Math.cos(theta) * radial + (random() - 0.5) * 0.002;
      const lat = centerLat + assetLatOffset + Math.sin(theta) * radial + (random() - 0.5) * 0.002;
      const height = asset.type === "terrain"
        ? 40 + random() * 110
        : asset.type === "imagery"
          ? 120 + random() * 260
          : asset.type === "3dtiles"
            ? 160 + random() * 520
            : 80 + random() * 300;
      const position = Cartesian3.fromDegrees(lon, lat, height);
      const importance = CesiumMath.clamp(importanceBase + (random() - 0.5) * 0.16, 0.05, 1);
      const radius = asset.type === "3dtiles"
        ? 22 + random() * 26
        : asset.type === "model"
          ? 10 + random() * 16
          : 8 + random() * 10;

      objects.push({
        id: asset.id * 100000 + index,
        assetId: asset.id,
        typeId: typeToId(asset.type),
        proxyKind: typeToProxyKind(asset.type, index),
        bounds: {
          center: [position.x, position.y, position.z],
          radius,
        },
        importance,
        baseHue: CesiumMath.clamp(typeToId(asset.type) * 0.22 + random() * 0.08, 0, 1),
        lod: createLodParams(asset.type, importance, radius),
      });
    }
  });

  return objects;
}
