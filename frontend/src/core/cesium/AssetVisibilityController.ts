import {
  Cartesian3,
  GeographicTilingScheme,
  ImageryLayer,
  Rectangle,
  SingleTileImageryProvider,
  UrlTemplateImageryProvider,
  Viewer,
} from "cesium";

import { fetchImageryRenderConfig } from "../../api/assets";
import type { Asset, LogLevel } from "../../app/types";
import { TerrainLoader } from "./TerrainLoader";
import { TilesetLoader } from "./TilesetLoader";
import { findAssetPosition, toAbsoluteAssetUrl, toRuntimeAssetUrl } from "./cesiumSetup";


type Logger = (message: string, level?: LogLevel) => void;


function isGeoTiffAsset(asset: Asset) {
  return /\.(tif|tiff)$/i.test(asset.file_path.trim());
}


async function createImageryLayer(viewer: Viewer, asset: Asset) {
  const absoluteUrl = toRuntimeAssetUrl(asset);

  if (absoluteUrl.includes("{z}") || absoluteUrl.includes("{x}") || absoluteUrl.includes("{y}")) {
    const provider = new UrlTemplateImageryProvider({
      url: absoluteUrl,
      minimumLevel: 0,
      maximumLevel: 22,
    });

    return viewer.imageryLayers.addImageryProvider(provider);
  }

  if (isGeoTiffAsset(asset)) {
    const config = await fetchImageryRenderConfig(asset.id);
    const rectangle = Rectangle.fromDegrees(
      config.rectangle.west,
      config.rectangle.south,
      config.rectangle.east,
      config.rectangle.north,
    );

    if (config.kind === "xyz") {
      const provider = new UrlTemplateImageryProvider({
        url: toAbsoluteAssetUrl(config.url_path),
        rectangle,
        tilingScheme: new GeographicTilingScheme({
          rectangle,
          numberOfLevelZeroTilesX: 1,
          numberOfLevelZeroTilesY: 1,
        }),
        tileWidth: config.tile_size,
        tileHeight: config.tile_size,
        minimumLevel: 0,
        maximumLevel: config.maximum_level,
        hasAlphaChannel: true,
      });
      return viewer.imageryLayers.addImageryProvider(provider);
    }

    const provider = new SingleTileImageryProvider({
      url: toAbsoluteAssetUrl(config.url_path),
      rectangle,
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
  private readonly imageryRectangles = new Map<number, Rectangle>();
  private readonly imageryLoadTasks = new Map<number, Promise<void>>();
  private readonly failedImageryIds = new Set<number>();
  private currentTerrainAsset: Asset | null = null;
  private applyVersion = 0;
  private destroyed = false;

  constructor(
    private viewer: Viewer,
    private log: Logger,
  ) {
    this.terrainLoader = new TerrainLoader(viewer, log);
    this.tilesetLoader = new TilesetLoader(viewer, log);
  }

  private isStale(version: number) {
    return this.destroyed || this.viewer.isDestroyed() || version !== this.applyVersion;
  }

  async applyAssets(assets: Asset[]) {
    const applyVersion = ++this.applyVersion;
    if (this.destroyed || this.viewer.isDestroyed()) {
      return;
    }

    const terrainAsset = assets.find((asset) => asset.type === "terrain") ?? null;
    this.currentTerrainAsset = terrainAsset;
    await this.terrainLoader.syncTerrain(terrainAsset);
    if (this.isStale(applyVersion)) {
      return;
    }

    const imageryAssets = assets.filter((asset) => asset.type === "imagery");
    const tilesetAssets = assets.filter((asset) => asset.type === "3dtiles");
    const modelAssets = assets.filter((asset) => asset.type === "model");

    const imageryIds = new Set(imageryAssets.map((asset) => asset.id));
    const tilesetIds = new Set(tilesetAssets.map((asset) => asset.id));
    const modelIds = new Set(modelAssets.map((asset) => asset.id));

    await Promise.all(imageryAssets.map(async (asset) => this.ensureImagery(asset)));
    await Promise.all(tilesetAssets.map(async (asset) => this.tilesetLoader.ensureTileset(asset)));
    await Promise.all(modelAssets.map(async (asset) => this.tilesetLoader.ensureModel(asset)));
    if (this.isStale(applyVersion)) {
      return;
    }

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
    if (didFly) {
      return;
    }

    const imageryRectangle = this.imageryRectangles.get(assetId);
    if (imageryRectangle) {
      this.viewer.camera.flyTo({
        destination: imageryRectangle,
        duration: 1.8,
      });
      return;
    }

    if (this.currentTerrainAsset?.id === assetId) {
      const { longitude, latitude, height } = findAssetPosition(this.currentTerrainAsset);
      this.viewer.camera.flyTo({
        destination: Cartesian3.fromDegrees(longitude, latitude, Math.max(height * 6, 28000)),
        duration: 1.8,
        orientation: {
          heading: 0,
          pitch: -1.15,
          roll: 0,
        },
      });
      return;
    }

    this.log("Selected asset is not currently mounted in the active scene host.", "warning");
  }

  async flyToVisibleAssets(assets: Asset[]) {
    const visibleTileAssets = assets.filter((asset) => asset.type === "3dtiles" || asset.type === "model");
    const didFly = await this.tilesetLoader.flyToMany(visibleTileAssets.map((asset) => asset.id));
    if (didFly) {
      return true;
    }

    const visibleImageryRectangles = assets
      .filter((asset) => asset.type === "imagery")
      .map((asset) => this.imageryRectangles.get(asset.id))
      .filter((rectangle): rectangle is Rectangle => Boolean(rectangle));

    if (visibleImageryRectangles.length) {
      const combinedRectangle = visibleImageryRectangles.slice(1).reduce(
        (result, rectangle) => Rectangle.union(result, rectangle, result),
        Rectangle.clone(visibleImageryRectangles[0]),
      );
      this.viewer.camera.flyTo({
        destination: combinedRectangle,
        duration: 1.8,
      });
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
    if (this.imageryLayers.has(asset.id) || this.failedImageryIds.has(asset.id)) {
      return;
    }

    const existingTask = this.imageryLoadTasks.get(asset.id);
    if (existingTask) {
      await existingTask;
      return;
    }

    const task = this.loadImagery(asset);
    this.imageryLoadTasks.set(asset.id, task);

    try {
      await task;
    } finally {
      if (this.imageryLoadTasks.get(asset.id) === task) {
        this.imageryLoadTasks.delete(asset.id);
      }
    }
  }

  private async loadImagery(asset: Asset) {
    try {
      const layer = await createImageryLayer(this.viewer, asset);
      if (this.destroyed || this.viewer.isDestroyed()) {
        this.viewer.imageryLayers.remove(layer, true);
        return;
      }

      layer.show = true;
      this.imageryLayers.set(asset.id, layer);
      this.imageryRectangles.set(asset.id, layer.imageryProvider.rectangle);
      this.log(`Imagery "${asset.name}" loaded.`, "success");
    } catch (error) {
      this.failedImageryIds.add(asset.id);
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
    this.imageryRectangles.delete(assetId);
    this.failedImageryIds.delete(assetId);
  }

  destroy() {
    this.destroyed = true;
    this.applyVersion += 1;
    this.imageryLoadTasks.clear();
    this.imageryRectangles.clear();
    this.failedImageryIds.clear();
    Array.from(this.imageryLayers.keys()).forEach((assetId) => this.removeImagery(assetId));
    this.tilesetLoader.destroy();
    this.terrainLoader.destroy();
    this.currentTerrainAsset = null;
  }
}
