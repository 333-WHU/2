import type { Asset } from "../app/types";
import { apiClient } from "./client";


interface ImageryRectangle {
  west: number;
  south: number;
  east: number;
  north: number;
}

export type ImageryRenderConfig =
  | {
      kind: "singleTile";
      source_format: string;
      width: number;
      height: number;
      url_path: string;
      rectangle: ImageryRectangle;
    }
  | {
      kind: "xyz";
      source_format: string;
      width: number;
      height: number;
      url_path: string;
      tile_size: number;
      maximum_level: number;
      rectangle: ImageryRectangle;
    };


export async function fetchAssets() {
  const response = await apiClient.get<Asset[]>("/assets");
  return response.data;
}


export async function fetchImageryRenderConfig(assetId: number) {
  const response = await apiClient.get<ImageryRenderConfig>(`/assets/${assetId}/imagery-config`);
  return response.data;
}
