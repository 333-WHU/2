import { CesiumTerrainProvider, EllipsoidTerrainProvider, Viewer, createWorldTerrainAsync } from "cesium";

import type { Asset, LogLevel } from "../../app/types";
import { toRuntimeAssetUrl } from "./cesiumSetup";


type Logger = (message: string, level?: LogLevel) => void;


export class TerrainLoader {
  private currentAssetId: number | null = null;
  private lastAttemptKey: string | null = null;
  private syncVersion = 0;
  private destroyed = false;

  private buildAttemptKey(asset: Asset | null) {
    if (!asset) {
      return null;
    }

    return `${asset.id}:${asset.file_path}`;
  }

  private isDirectCesiumTerrainSource(asset: Asset) {
    const normalized = asset.file_path.trim().toLowerCase();

    if (normalized.endsWith(".tif") || normalized.endsWith(".tiff") || normalized.endsWith(".img")) {
      return false;
    }

    if (normalized.endsWith(".json") || normalized.endsWith("/layer.json")) {
      return true;
    }

    if (normalized.endsWith(".terrain")) {
      return false;
    }

    return true;
  }

  constructor(
    private viewer: Viewer,
    private log: Logger,
  ) {}

  private hasLiveViewer() {
    return !this.viewer.isDestroyed();
  }

  private canMutateViewer() {
    return !this.destroyed && this.hasLiveViewer();
  }

  private isStale(version: number) {
    return version !== this.syncVersion || !this.canMutateViewer();
  }

  private applyEllipsoidFallback() {
    if (!this.hasLiveViewer()) {
      return;
    }

    this.viewer.terrainProvider = new EllipsoidTerrainProvider();
    this.viewer.scene.verticalExaggeration = 1.0;
    this.viewer.scene.verticalExaggerationRelativeHeight = 0.0;
  }

  private applyTerrainProvider(provider: CesiumTerrainProvider) {
    if (!this.canMutateViewer()) {
      return false;
    }

    this.viewer.terrainProvider = provider;
    this.viewer.scene.globe.enableLighting = true;
    this.viewer.scene.verticalExaggeration = 2.2;
    this.viewer.scene.verticalExaggerationRelativeHeight = 0.0;
    return true;
  }

  async syncTerrain(asset: Asset | null) {
    const syncVersion = ++this.syncVersion;
    if (!this.canMutateViewer()) {
      return;
    }

    if (!asset) {
      if (this.currentAssetId === null) {
        return;
      }

      this.applyEllipsoidFallback();
      this.currentAssetId = null;
      this.lastAttemptKey = null;
      this.log("Terrain reset to ellipsoid fallback.", "info");
      return;
    }

    const attemptKey = this.buildAttemptKey(asset);
    if (this.currentAssetId === asset.id || this.lastAttemptKey === attemptKey) {
      return;
    }

    this.lastAttemptKey = attemptKey;

    if (!this.isDirectCesiumTerrainSource(asset)) {
      try {
        const fallbackProvider = await createWorldTerrainAsync({
          requestVertexNormals: true,
          requestWaterMask: true,
        });
        if (this.isStale(syncVersion) || !this.applyTerrainProvider(fallbackProvider)) {
          return;
        }
        this.currentAssetId = asset.id;
        this.log(
          `Terrain "${asset.name}" points to a raster DEM (${asset.file_path}), which this viewer cannot render directly as Cesium terrain. Falling back to Cesium World Terrain.`,
          "warning",
        );
      } catch (fallbackError) {
        if (this.isStale(syncVersion)) {
          return;
        }
        this.applyEllipsoidFallback();
        this.currentAssetId = asset.id;
        this.log(
          `Terrain "${asset.name}" is a raster DEM source (${asset.file_path}) and cannot be rendered directly as Cesium terrain. World Terrain fallback also failed: ${String(fallbackError)}`,
          "warning",
        );
      }
      return;
    }

    try {
      const terrainUrl = toRuntimeAssetUrl(asset);
      const provider = await CesiumTerrainProvider.fromUrl(terrainUrl, {
        requestVertexNormals: true,
        requestWaterMask: true,
      });

      if (this.isStale(syncVersion) || !this.applyTerrainProvider(provider)) {
        return;
      }
      this.currentAssetId = asset.id;
      this.log(`Terrain "${asset.name}" loaded.`, "success");
    } catch (error) {
      try {
        const fallbackProvider = await createWorldTerrainAsync({
          requestVertexNormals: true,
          requestWaterMask: true,
        });
        if (this.isStale(syncVersion) || !this.applyTerrainProvider(fallbackProvider)) {
          return;
        }
        this.currentAssetId = asset.id;
        this.log(
          `Terrain "${asset.name}" could not be loaded from the asset source; falling back to Cesium World Terrain.`,
          "warning",
        );
      } catch (fallbackError) {
        if (this.isStale(syncVersion)) {
          return;
        }
        this.applyEllipsoidFallback();
        this.currentAssetId = null;
        this.log(
          `Terrain "${asset.name}" failed to load: ${String(error)}. World Terrain fallback also failed: ${String(fallbackError)}`,
          "warning",
        );
      }
    }
  }

  destroy() {
    this.applyEllipsoidFallback();
    this.destroyed = true;
    this.syncVersion += 1;
    this.currentAssetId = null;
    this.lastAttemptKey = null;
  }
}
