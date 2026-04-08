import { CesiumTerrainProvider, EllipsoidTerrainProvider, Viewer } from "cesium";

import type { Asset, LogLevel } from "../../app/types";
import { toRuntimeAssetUrl } from "./cesiumSetup";


type Logger = (message: string, level?: LogLevel) => void;


export class TerrainLoader {
  private currentAssetId: number | null = null;

  constructor(
    private viewer: Viewer,
    private log: Logger,
  ) {}

  async syncTerrain(asset: Asset | null) {
    if (!asset) {
      if (this.currentAssetId === null) {
        return;
      }

      this.viewer.terrainProvider = new EllipsoidTerrainProvider();
      this.currentAssetId = null;
      this.log("Terrain reset to ellipsoid fallback.", "info");
      return;
    }

    if (this.currentAssetId === asset.id) {
      return;
    }

    try {
      const terrainUrl = toRuntimeAssetUrl(asset);
      const provider = await CesiumTerrainProvider.fromUrl(terrainUrl, {
        requestVertexNormals: true,
        requestWaterMask: true,
      });

      this.viewer.terrainProvider = provider;
      this.viewer.scene.globe.enableLighting = true;
      this.currentAssetId = asset.id;
      this.log(`Terrain "${asset.name}" loaded.`, "success");
    } catch (error) {
      this.viewer.terrainProvider = new EllipsoidTerrainProvider();
      this.currentAssetId = null;
      this.log(`Terrain "${asset.name}" failed to load: ${String(error)}`, "warning");
    }
  }

  destroy() {
    this.viewer.terrainProvider = new EllipsoidTerrainProvider();
    this.currentAssetId = null;
  }
}
