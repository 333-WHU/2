import type { ImportanceLevel } from "../../app/types";


export type LodLevel = 0 | 1 | 2;
export type ProxyObjectKind =
  | "building-instance"
  | "mesh-instance"
  | "bbox-proxy"
  | "tile-proxy";

export interface BoundingSphere {
  center: [number, number, number];
  radius: number;
}

export interface ObjectLodParams {
  nearDistance: number;
  midDistance: number;
  screenSpaceErrorBias: number;
}

export interface RenderProxyObject {
  id: number;
  assetId: number;
  typeId: number;
  proxyKind: ProxyObjectKind;
  bounds: BoundingSphere;
  importance: number;
  baseHue: number;
  lod: ObjectLodParams;
}

export interface CameraFrameState {
  viewProjection: Float32Array;
  viewportWidth: number;
  viewportHeight: number;
  cameraPosition: [number, number, number];
  timeMs: number;
}

export interface CullCandidate {
  object: RenderProxyObject;
  ndcX: number;
  ndcY: number;
  ndcZ: number;
  clipW: number;
  distance: number;
  projectedRadiusPx: number;
  screenSpaceError: number;
  visible: boolean;
}

export interface ScheduledInstance {
  id: number;
  assetId: number;
  lod: LodLevel;
  ndcX: number;
  ndcY: number;
  ndcZ: number;
  pointSize: number;
  color: [number, number, number, number];
  visible: boolean;
  distance: number;
  importance: number;
  projectedRadiusPx: number;
  proxyKind: ProxyObjectKind;
}

export interface RendererRuleOptions {
  typeMask: number;
  minImportance: number;
  minImportanceLabel: ImportanceLevel | "all";
}

export interface RendererFrameStats {
  fps: number;
  visibleCount: number;
  culledCount: number;
  objectCount: number;
  drawCalls: number;
  cpuScheduleTimeMs: number;
  cpuTimeMs: number;
  gpuTimeMs: number;
  frameTimeMs: number;
  memoryMb: number;
  hiddenByRulesCount: number;
  hiddenByTypeCount: number;
  hiddenByImportanceCount: number;
  compactionCount: number;
  compactionRatio: number;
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
  visibleListCapacity: number;
  frameGraphPassCount: number;
  pipelineCacheSize: number;
  bindGroupCacheSize: number;
}

export interface RendererDebugOptions {
  showBoundingBoxes: boolean;
  debugLodColors: boolean;
  emitConsoleLogs: boolean;
  overlayEnabled: boolean;
  rules: RendererRuleOptions;
}
