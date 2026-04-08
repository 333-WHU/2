export type AssetType = "3dtiles" | "terrain" | "imagery" | "model";
export type ImportanceLevel = "low" | "medium" | "high" | "critical";
export type Mode = "compare" | "webgpu" | "webgl";
export type LogLevel = "info" | "success" | "warning" | "error";
export type LogFilter = "all" | LogLevel;
export type RendererRuntime = "webgpu" | "webgl";
export type RendererViewId = "compare-left" | "compare-right" | "webgpu-main" | "webgl-main";
export type BufferStrategy = "queue-write" | "staging-copy" | "double-buffer" | "triple-buffer" | "ring-buffer";
export type CameraCommandType = "reset" | "focus-visible";

export interface Asset {
  id: number;
  name: string;
  type: AssetType;
  file_path: string;
  description: string;
  importance_level: ImportanceLevel;
  original_filename: string;
  content_type: string;
  file_size: number;
  enabled: boolean;
  visible_by_default: boolean;
  scene_ids: number[];
  scene_names: string[];
  scene_count: number;
  created_at: string;
  updated_at: string;
}

export interface Scene {
  id: number;
  name: string;
  description: string;
  is_default: boolean;
  asset_ids: number[];
  asset_count: number;
  created_at: string;
  updated_at: string;
}

export interface PerformanceHistoryPoint {
  fps: number;
  frameTimeMs: number;
  timestamp: number;
}

export interface PerformanceSnapshot {
  viewId: RendererViewId;
  mode: Mode;
  runtime: RendererRuntime;
  fps: number;
  frameTimeMs: number;
  gpuTimeMs: number;
  cpuTimeMs: number;
  drawCalls: number;
  memoryMb: number;
  loadedAssetCount: number;
  objectCount: number;
  visibleCount: number;
  culledCount: number;
  hiddenByRulesCount: number;
  hiddenByTypeCount: number;
  hiddenByImportanceCount: number;
  compactionCount: number;
  compactionRatio: number;
  cpuScheduleTimeMs: number;
  bufferUpdateBytes: number;
  bufferUpdateCount: number;
  dirtyRangeBytes: number;
  dirtyRangeCount: number;
  fullUploadCount: number;
  partialUploadCount: number;
  lod0Count: number;
  lod1Count: number;
  lod2Count: number;
  batchCount: number;
  materialBucketCount: number;
  geometryBucketCount: number;
  stateChanges: number;
  ringBufferDepth: number;
  bufferStrategy: BufferStrategy;
  visibleListCapacity: number;
  frameGraphPassCount: number;
  pipelineCacheSize: number;
  bindGroupCacheSize: number;
}

export interface RendererProfile {
  id: RendererViewId;
  runtime: RendererRuntime;
  title: string;
  subtitle: string;
  debugOverlay: boolean;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface FocusRequest {
  assetId: number;
  requestKey: number;
}

export interface CameraCommand {
  type: CameraCommandType;
  requestKey: number;
}
