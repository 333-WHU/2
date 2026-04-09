import {
  BoundingSphere,
  Cartesian3,
  Cesium3DTileset,
  HeadingPitchRange,
  HeadingPitchRoll,
  Model,
  Transforms,
  Viewer,
} from "cesium";

import type { Asset, LogLevel } from "../../app/types";
import { findAssetPosition, toRuntimeAssetUrl } from "./cesiumSetup";


type Logger = (message: string, level?: LogLevel) => void;


function getModelFileExtension(asset: Asset) {
  const normalizedPath = asset.file_path.trim().toLowerCase();
  const dotIndex = normalizedPath.lastIndexOf(".");
  return dotIndex >= 0 ? normalizedPath.slice(dotIndex) : "";
}


function isCesiumRenderableModelAsset(asset: Asset) {
  return [".glb", ".gltf"].includes(getModelFileExtension(asset));
}


function createModelMatrix(asset: Asset) {
  const { longitude, latitude, height } = findAssetPosition(asset);
  const origin = Cartesian3.fromDegrees(longitude, latitude, height);
  const hpr = new HeadingPitchRoll(0, 0, 0);

  return Transforms.headingPitchRollToFixedFrame(origin, hpr);
}


export class TilesetLoader {
  private tilesets = new Map<number, Cesium3DTileset>();
  private models = new Map<number, Model>();

  constructor(
    private viewer: Viewer,
    private log: Logger,
  ) {}

  getLoadedTilesetIds() {
    return Array.from(this.tilesets.keys());
  }

  getLoadedModelIds() {
    return Array.from(this.models.keys());
  }

  async ensureTileset(asset: Asset) {
    if (this.tilesets.has(asset.id)) {
      return this.tilesets.get(asset.id) ?? null;
    }

    try {
      const assetUrl = toRuntimeAssetUrl(asset);
      const tileset = await Cesium3DTileset.fromUrl(assetUrl, {
        skipLevelOfDetail: false,
        maximumScreenSpaceError: 10,
        baseScreenSpaceError: 256,
        dynamicScreenSpaceError: false,
        preferLeaves: true,
        preloadFlightDestinations: true,
        cullRequestsWhileMoving: false,
        loadSiblings: true,
      });

      tileset.maximumScreenSpaceError = 10;
      tileset.dynamicScreenSpaceError = false;
      tileset.preferLeaves = true;
      tileset.preloadFlightDestinations = true;
      tileset.cullRequestsWhileMoving = false;
      tileset.foveatedScreenSpaceError = false;
      this.viewer.scene.primitives.add(tileset);
      this.tilesets.set(asset.id, tileset);
      this.log(`3D Tiles "${asset.name}" loaded.`, "success");
      return tileset;
    } catch (error) {
      this.log(`3D Tiles "${asset.name}" failed to load: ${String(error)}`, "warning");
      return null;
    }
  }

  async ensureModel(asset: Asset) {
    if (this.models.has(asset.id)) {
      return this.models.get(asset.id) ?? null;
    }

    if (!isCesiumRenderableModelAsset(asset)) {
      this.log(
        `Model "${asset.name}" uses ${getModelFileExtension(asset) || "an unsupported format"}. Current Cesium loader only supports .glb/.gltf; convert asset #${asset.id} before rendering.`,
        "warning",
      );
      return null;
    }

    try {
      const assetUrl = toRuntimeAssetUrl(asset);
      const model = await Model.fromGltfAsync({
        url: assetUrl,
        modelMatrix: createModelMatrix(asset),
        show: true,
        scale: 1,
      });

      this.viewer.scene.primitives.add(model);
      this.models.set(asset.id, model);
      this.log(`Model "${asset.name}" loaded.`, "success");
      return model;
    } catch (error) {
      this.log(`Model "${asset.name}" failed to load: ${String(error)}`, "warning");
      return null;
    }
  }

  removeTileset(assetId: number) {
    const tileset = this.tilesets.get(assetId);
    if (!tileset) {
      return;
    }

    this.viewer.scene.primitives.remove(tileset);
    if (!tileset.isDestroyed()) {
      tileset.destroy();
    }
    this.tilesets.delete(assetId);
  }

  removeModel(assetId: number) {
    const model = this.models.get(assetId);
    if (!model) {
      return;
    }

    this.viewer.scene.primitives.remove(model);
    if (!model.isDestroyed()) {
      model.destroy();
    }
    this.models.delete(assetId);
  }

  async flyTo(assetId: number) {
    const tileset = this.tilesets.get(assetId);
    if (tileset) {
      await this.viewer.flyTo(tileset, { duration: 1.8 });
      return true;
    }

    const model = this.models.get(assetId);
    if (model) {
      this.viewer.camera.flyToBoundingSphere(model.boundingSphere, {
        duration: 1.8,
        offset: new HeadingPitchRange(0, -0.45, Math.max(model.boundingSphere.radius * 2.2, 12)),
      });
      return true;
    }

    return false;
  }

  async flyToMany(assetIds: number[]) {
    const spheres: BoundingSphere[] = [];

    assetIds.forEach((assetId) => {
      const tileset = this.tilesets.get(assetId);
      if (tileset) {
        spheres.push(tileset.boundingSphere);
      }

      const model = this.models.get(assetId);
      if (model) {
        spheres.push(model.boundingSphere);
      }
    });

    if (!spheres.length) {
      return false;
    }

    const unionSphere = BoundingSphere.fromBoundingSpheres(spheres);
    this.viewer.camera.flyToBoundingSphere(unionSphere, {
      duration: 1.8,
      offset: new HeadingPitchRange(0, -0.55, Math.max(unionSphere.radius * 2.8, 24)),
    });
    return true;
  }

  destroy() {
    Array.from(this.tilesets.keys()).forEach((assetId) => this.removeTileset(assetId));
    Array.from(this.models.keys()).forEach((assetId) => this.removeModel(assetId));
  }
}
