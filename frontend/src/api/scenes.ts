import type { Asset, Scene } from "../app/types";
import { apiClient } from "./client";


export async function fetchScenes() {
  const response = await apiClient.get<Scene[]>("/scenes");
  return response.data;
}


export async function fetchDefaultScene() {
  const response = await apiClient.get<Scene>("/scenes/default");
  return response.data;
}


export async function fetchSceneAssets(sceneId: number) {
  const response = await apiClient.get<Asset[]>(`/scenes/${sceneId}/assets`);
  return response.data;
}


export async function fetchDefaultSceneAssets() {
  const response = await apiClient.get<Asset[]>("/scenes/default/assets");
  return response.data;
}
