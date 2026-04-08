import type { Asset } from "../app/types";
import { apiClient } from "./client";


export async function fetchAssets() {
  const response = await apiClient.get<Asset[]>("/assets");
  return response.data;
}
