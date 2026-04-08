import {
  ImageryLayer,
  Rectangle,
  SingleTileImageryProvider,
  UrlTemplateImageryProvider,
  Viewer,
} from "cesium";

import type { Asset, LogLevel } from "../../app/types";
import { TerrainLoader } from "./TerrainLoader";
import { TilesetLoader } from "./TilesetLoader";
import { toRuntimeAssetUrl } from "./cesiumSetup";


type Logger = (message: string, level?: LogLevel) => void;


function createImageryLayer(viewer: Viewer, asset: Asset) {
  const absoluteUrl = toRuntimeAssetUrl(asset);

  if (absoluteUrl.includes("{z}") || absoluteUrl.includes("{x}") || absoluteUrl.includes("{y}")) {
    const provider = new UrlTemplateImageryProvider({
      url: absoluteUrl,
      minimumLevel: 0,
      maximumLevel: 22,
    });

    return viewer.imageryLayers.addImageryProvider(provider);
  }

  if (/\.(png|jpg|jpeg|webp)$/i.test(absoluteUrl)) {
    const provider = new SingleTileImageryProvider({
      url: absoluteUrl,
      rectangle: Rectangle.MAX_VALUE,
    });
    return viewer.imageryLayers.addImageryProvider(provider);
  }

  throw new Error("Unsupported imagery asset. Use an XYZ template URL or a georeferenced single image.");
}


export class AssetVisibilityController {
  private readonly terrainLoader: TerrainLoader;
  private readonly tilesetLoader: TilesetLoader;
  private readonly imageryLayers = new Map<number, ImageryLayer>();

  constructor(
    private viewer: Viewer,
    private log: Logger,
  ) {
    this.terrainLoader = new TerrainLoader(viewer, log);
    this.tilesetLoader = new TilesetLoader(viewer, log);
  }

  async applyAssets(assets: Asset[]) {
    const terrainAsset = assets.find((asset) => asset.type === "terrain") ?? null;
    await this.terrainLoader.syncTerrain(terrainAsset);

    const imageryAssets = assets.filter((asset) => asset.type === "imagery");
    const tilesetAssets = assets.filter((asset) => asset.type === "3dtiles");
    const modelAssets = assets.filter((asset) => asset.type === "model");

    const imageryIds = new Set(imageryAssets.map((asset) => asset.id));
    const tilesetIds = new Set(tilesetAssets.map((asset) => asset.id));
    const modelIds = new Set(modelAssets.map((asset) => asset.id));

    await Promise.all(imageryAssets.map(async (asset) => this.ensureImagery(asset)));
    await Promise.all(tilesetAssets.map(async (asset) => this.tilesetLoader.ensureTileset(asset)));
    await Promise.all(modelAssets.map(async (asset) => this.tilesetLoader.ensureModel(asset)));

    Array.from(this.imageryLayers.keys())
      .filter((assetId) => !imageryIds.has(assetId))
      .forEach((assetId) => this.removeImagery(assetId));

    this.tilesetLoader
      .getLoadedTilesetIds()
      .filter((assetId) => !tilesetIds.has(assetId))
      .forEach((assetId) => this.tilesetLoader.removeTileset(assetId));

    this.tilesetLoader
      .getLoadedModelIds()
      .filter((assetId) => !modelIds.has(assetId))
      .forEach((assetId) => this.tilesetLoader.removeModel(assetId));
  }

  async flyToAsset(assetId: number) {
    const didFly = await this.tilesetLoader.flyTo(assetId);
    if (!didFly) {
      this.log("Selected model is not currently mounted in the active scene host.", "warning");
    }
  }

  async flyToVisibleAssets(assets: Asset[]) {
    const visibleTileAssets = assets.filter((asset) => asset.type === "3dtiles" || asset.type === "model");
    const didFly = await this.tilesetLoader.flyToMany(visibleTileAssets.map((asset) => asset.id));
    if (didFly) {
      return true;
    }

    if (!assets.length) {
      return false;
    }

    await this.viewer.flyTo(this.viewer.entities, { duration: 1.4 });
    return true;
  }

  resetView() {
    this.viewer.camera.flyHome(1.4);
  }

  private async ensureImagery(asset: Asset) {
    if (this.imageryLayers.has(asset.id)) {
      return;
    }

    try {
      const layer = createImageryLayer(this.viewer, asset);
      layer.show = true;
      this.imageryLayers.set(asset.id, layer);
      this.log(`Imagery "${asset.name}" loaded.`, "success");
    } catch (error) {
      this.log(`Imagery "${asset.name}" failed to load: ${String(error)}`, "warning");
    }
  }

  private removeImagery(assetId: number) {
    const layer = this.imageryLayers.get(assetId);
    if (!layer) {
      return;
    }

    this.viewer.imageryLayers.remove(layer, true);
    this.imageryLayers.delete(assetId);
  }

  destroy() {
    Array.from(this.imageryLayers.keys()).forEach((assetId) => this.removeImagery(assetId));
    this.tilesetLoader.destroy();
    this.terrainLoader.destroy();
  }
}
