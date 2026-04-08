import { create } from "zustand";

import { fetchAssets } from "../api/assets";
import { fetchDefaultScene, fetchDefaultSceneAssets, fetchSceneAssets, fetchScenes } from "../api/scenes";
import type {
  Asset,
  AssetType,
  BufferStrategy,
  CameraCommand,
  CameraCommandType,
  FocusRequest,
  ImportanceLevel,
  LogEntry,
  LogFilter,
  LogLevel,
  Mode,
  PerformanceHistoryPoint,
  PerformanceSnapshot,
  RendererViewId,
  Scene,
} from "../app/types";
import { getPrimaryRendererViewId, getSceneModeConfig } from "../core/cesium/SceneModeSwitcher";


interface AppState {
  assets: Asset[];
  scenes: Scene[];
  selectedSceneId: number | null;
  selectedAssetIds: number[];
  assetTypeVisibility: Record<AssetType, boolean>;
  minImportanceFilter: ImportanceLevel | "all";
  logs: LogEntry[];
  logFilter: LogFilter;
  logSearchText: string;
  rendererStats: Record<RendererViewId, PerformanceSnapshot>;
  statHistory: Record<RendererViewId, PerformanceHistoryPoint[]>;
  focusRequest: FocusRequest | null;
  cameraCommand: CameraCommand | null;
  isBooting: boolean;
  activeMode: Mode;
  showBoundingBoxes: boolean;
  showDebugOverlay: boolean;
  cameraSyncEnabled: boolean;
  bufferStrategy: BufferStrategy;
  fetchBootstrapData: () => Promise<void>;
  setSelectedScene: (sceneId: number | null) => Promise<void>;
  toggleAsset: (assetId: number) => void;
  toggleAssetType: (type: AssetType) => void;
  setImportanceFilter: (level: ImportanceLevel | "all") => void;
  toggleBoundingBoxes: () => void;
  toggleDebugOverlay: () => void;
  toggleCameraSync: () => void;
  setBufferStrategy: (strategy: BufferStrategy) => void;
  setLogFilter: (filter: LogFilter) => void;
  setLogSearchText: (value: string) => void;
  appendLog: (message: string, level?: LogLevel) => void;
  setMode: (mode: Mode) => void;
  refreshStats: () => void;
  requestAssetFocus: (assetId: number) => void;
  requestCameraCommand: (type: CameraCommandType) => void;
  commitRendererStats: (viewId: RendererViewId, stats: Partial<PerformanceSnapshot>) => void;
}


const rendererBaselines: Record<RendererViewId, Omit<PerformanceSnapshot, "viewId" | "mode" | "loadedAssetCount">> = {
  "compare-left": {
    runtime: "webgl",
    fps: 0,
    frameTimeMs: 0,
    gpuTimeMs: 0,
    cpuTimeMs: 0,
    drawCalls: 0,
    memoryMb: 0,
    objectCount: 0,
    visibleCount: 0,
    culledCount: 0,
    hiddenByRulesCount: 0,
    hiddenByTypeCount: 0,
    hiddenByImportanceCount: 0,
    compactionCount: 0,
    compactionRatio: 0,
    cpuScheduleTimeMs: 0,
    bufferUpdateBytes: 0,
    bufferUpdateCount: 0,
    dirtyRangeBytes: 0,
    dirtyRangeCount: 0,
    fullUploadCount: 0,
    partialUploadCount: 0,
    lod0Count: 0,
    lod1Count: 0,
    lod2Count: 0,
    batchCount: 0,
    materialBucketCount: 0,
    geometryBucketCount: 0,
    stateChanges: 0,
    ringBufferDepth: 1,
    bufferStrategy: "queue-write",
    visibleListCapacity: 0,
    frameGraphPassCount: 0,
    pipelineCacheSize: 0,
    bindGroupCacheSize: 0,
  },
  "compare-right": {
    runtime: "webgpu",
    fps: 0,
    frameTimeMs: 0,
    gpuTimeMs: 0,
    cpuTimeMs: 0,
    drawCalls: 0,
    memoryMb: 0,
    objectCount: 0,
    visibleCount: 0,
    culledCount: 0,
    hiddenByRulesCount: 0,
    hiddenByTypeCount: 0,
    hiddenByImportanceCount: 0,
    compactionCount: 0,
    compactionRatio: 0,
    cpuScheduleTimeMs: 0,
    bufferUpdateBytes: 0,
    bufferUpdateCount: 0,
    dirtyRangeBytes: 0,
    dirtyRangeCount: 0,
    fullUploadCount: 0,
    partialUploadCount: 0,
    lod0Count: 0,
    lod1Count: 0,
    lod2Count: 0,
    batchCount: 0,
    materialBucketCount: 0,
    geometryBucketCount: 0,
    stateChanges: 0,
    ringBufferDepth: 1,
    bufferStrategy: "queue-write",
    visibleListCapacity: 0,
    frameGraphPassCount: 0,
    pipelineCacheSize: 0,
    bindGroupCacheSize: 0,
  },
  "webgpu-main": {
    runtime: "webgpu",
    fps: 0,
    frameTimeMs: 0,
    gpuTimeMs: 0,
    cpuTimeMs: 0,
    drawCalls: 0,
    memoryMb: 0,
    objectCount: 0,
    visibleCount: 0,
    culledCount: 0,
    hiddenByRulesCount: 0,
    hiddenByTypeCount: 0,
    hiddenByImportanceCount: 0,
    compactionCount: 0,
    compactionRatio: 0,
    cpuScheduleTimeMs: 0,
    bufferUpdateBytes: 0,
    bufferUpdateCount: 0,
    dirtyRangeBytes: 0,
    dirtyRangeCount: 0,
    fullUploadCount: 0,
    partialUploadCount: 0,
    lod0Count: 0,
    lod1Count: 0,
    lod2Count: 0,
    batchCount: 0,
    materialBucketCount: 0,
    geometryBucketCount: 0,
    stateChanges: 0,
    ringBufferDepth: 1,
    bufferStrategy: "queue-write",
    visibleListCapacity: 0,
    frameGraphPassCount: 0,
    pipelineCacheSize: 0,
    bindGroupCacheSize: 0,
  },
  "webgl-main": {
    runtime: "webgl",
    fps: 0,
    frameTimeMs: 0,
    gpuTimeMs: 0,
    cpuTimeMs: 0,
    drawCalls: 0,
    memoryMb: 0,
    objectCount: 0,
    visibleCount: 0,
    culledCount: 0,
    hiddenByRulesCount: 0,
    hiddenByTypeCount: 0,
    hiddenByImportanceCount: 0,
    compactionCount: 0,
    compactionRatio: 0,
    cpuScheduleTimeMs: 0,
    bufferUpdateBytes: 0,
    bufferUpdateCount: 0,
    dirtyRangeBytes: 0,
    dirtyRangeCount: 0,
    fullUploadCount: 0,
    partialUploadCount: 0,
    lod0Count: 0,
    lod1Count: 0,
    lod2Count: 0,
    batchCount: 0,
    materialBucketCount: 0,
    geometryBucketCount: 0,
    stateChanges: 0,
    ringBufferDepth: 1,
    bufferStrategy: "queue-write",
    visibleListCapacity: 0,
    frameGraphPassCount: 0,
    pipelineCacheSize: 0,
    bindGroupCacheSize: 0,
  },
};


const IMPORTANCE_ORDER: Record<ImportanceLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};


function createLog(message: string, level: LogLevel = "info"): LogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    timestamp: new Date().toLocaleTimeString(),
    level,
    message,
  };
}


function createSnapshot(viewId: RendererViewId, mode: Mode): PerformanceSnapshot {
  const baseline = rendererBaselines[viewId];

  return {
    viewId,
    mode,
    runtime: baseline.runtime,
    fps: baseline.fps,
    frameTimeMs: baseline.frameTimeMs,
    gpuTimeMs: baseline.gpuTimeMs,
    cpuTimeMs: baseline.cpuTimeMs,
    drawCalls: baseline.drawCalls,
    memoryMb: baseline.memoryMb,
    loadedAssetCount: 0,
    objectCount: baseline.objectCount,
    visibleCount: baseline.visibleCount,
    culledCount: baseline.culledCount,
    hiddenByRulesCount: baseline.hiddenByRulesCount,
    hiddenByTypeCount: baseline.hiddenByTypeCount,
    hiddenByImportanceCount: baseline.hiddenByImportanceCount,
    compactionCount: baseline.compactionCount,
    compactionRatio: baseline.compactionRatio,
    cpuScheduleTimeMs: baseline.cpuScheduleTimeMs,
    bufferUpdateBytes: baseline.bufferUpdateBytes,
    bufferUpdateCount: baseline.bufferUpdateCount,
    dirtyRangeBytes: baseline.dirtyRangeBytes,
    dirtyRangeCount: baseline.dirtyRangeCount,
    fullUploadCount: baseline.fullUploadCount,
    partialUploadCount: baseline.partialUploadCount,
    lod0Count: baseline.lod0Count,
    lod1Count: baseline.lod1Count,
    lod2Count: baseline.lod2Count,
    batchCount: baseline.batchCount,
    materialBucketCount: baseline.materialBucketCount,
    geometryBucketCount: baseline.geometryBucketCount,
    stateChanges: baseline.stateChanges,
    ringBufferDepth: baseline.ringBufferDepth,
    bufferStrategy: baseline.bufferStrategy,
    visibleListCapacity: baseline.visibleListCapacity,
    frameGraphPassCount: baseline.frameGraphPassCount,
    pipelineCacheSize: baseline.pipelineCacheSize,
    bindGroupCacheSize: baseline.bindGroupCacheSize,
  };
}


function pickFallbackAssetIds(assets: Asset[]) {
  return assets.filter((asset) => asset.enabled && asset.visible_by_default).map((asset) => asset.id);
}


function pickAssetIdsForScene(scene: Scene | null, assets: Asset[]) {
  if (!scene) {
    return pickFallbackAssetIds(assets);
  }

  return scene.asset_ids.filter((assetId) => assets.some((asset) => asset.id === assetId && asset.enabled));
}


export function selectGroupedAssets(assets: Asset[]) {
  return {
    terrain: assets.filter((asset) => asset.type === "terrain"),
    imagery: assets.filter((asset) => asset.type === "imagery"),
    "3dtiles": assets.filter((asset) => asset.type === "3dtiles"),
    model: assets.filter((asset) => asset.type === "model"),
  };
}


export function selectVisibleAssets(
  state: Pick<AppState, "assets" | "selectedAssetIds" | "assetTypeVisibility">,
) {
  return state.assets.filter(
    (asset) =>
      asset.enabled &&
      state.selectedAssetIds.includes(asset.id) &&
      state.assetTypeVisibility[asset.type],
  );
}


export function selectOverlayAssets(
  state: Pick<AppState, "assets" | "selectedAssetIds">,
) {
  return state.assets.filter(
    (asset) => asset.enabled && state.selectedAssetIds.includes(asset.id),
  );
}


export function selectFilteredLogs(state: Pick<AppState, "logs" | "logFilter" | "logSearchText">) {
  const keyword = state.logSearchText.trim().toLowerCase();

  return state.logs.filter((log) => {
    const matchesLevel = state.logFilter === "all" || log.level === state.logFilter;
    const matchesKeyword = keyword.length === 0 || log.message.toLowerCase().includes(keyword);
    return matchesLevel && matchesKeyword;
  });
}


export function selectStatsForMode(state: Pick<AppState, "activeMode" | "rendererStats">) {
  const config = getSceneModeConfig(state.activeMode);
  return config.rendererViews.map((profile) => state.rendererStats[profile.id]);
}


export function selectPrimaryStat(state: Pick<AppState, "activeMode" | "rendererStats">) {
  if (state.activeMode === "compare") {
    return state.rendererStats["compare-right"];
  }

  return state.rendererStats[getPrimaryRendererViewId(state.activeMode)];
}


export function selectPrimaryStatHistory(
  state: Pick<AppState, "activeMode" | "statHistory">,
) {
  if (state.activeMode === "compare") {
    return state.statHistory["compare-right"];
  }

  return state.statHistory[getPrimaryRendererViewId(state.activeMode)];
}


export const useAppStore = create<AppState>((set, get) => ({
  assets: [],
  scenes: [],
  selectedSceneId: null,
  selectedAssetIds: [],
  assetTypeVisibility: {
    terrain: true,
    imagery: true,
    "3dtiles": true,
    model: true,
  },
  minImportanceFilter: "all",
  logs: [createLog("Workbench initialized. Awaiting backend handshake.", "info")],
  logFilter: "all",
  logSearchText: "",
  rendererStats: {
    "compare-left": createSnapshot("compare-left", "compare"),
    "compare-right": createSnapshot("compare-right", "compare"),
    "webgpu-main": createSnapshot("webgpu-main", "webgpu"),
    "webgl-main": createSnapshot("webgl-main", "webgl"),
  },
  statHistory: {
    "compare-left": [],
    "compare-right": [],
    "webgpu-main": [],
    "webgl-main": [],
  },
  focusRequest: null,
  cameraCommand: null,
  isBooting: false,
  activeMode: "compare",
  showBoundingBoxes: false,
  showDebugOverlay: true,
  cameraSyncEnabled: true,
  bufferStrategy: "queue-write",

  appendLog: (message, level = "info") =>
    set((state) => ({
      logs: [createLog(message, level), ...state.logs].slice(0, 120),
    })),

  setMode: (mode) => {
    set({ activeMode: mode });
  },

  setLogFilter: (filter) => {
    set({ logFilter: filter });
  },

  setLogSearchText: (value) => {
    set({ logSearchText: value });
  },

  setSelectedScene: async (sceneId) => {
    const state = get();
    const scene = sceneId === null ? null : state.scenes.find((item) => item.id === sceneId) ?? null;

    if (scene === null) {
      const selectedAssetIds = pickFallbackAssetIds(state.assets);
      set({ selectedSceneId: null, selectedAssetIds });
      state.appendLog("Scene selection cleared. Reverted to manual default asset set.", "info");
      state.refreshStats();
      return;
    }

    try {
      const sceneAssets = await fetchSceneAssets(scene.id);
      const selectedAssetIds = sceneAssets.map((asset) => asset.id);
      set({ selectedSceneId: scene.id, selectedAssetIds });
      state.appendLog(
        `Scene switched to "${scene.name}" with ${selectedAssetIds.length} backend-bound assets.`,
        "info",
      );
      state.refreshStats();
    } catch (error) {
      const selectedAssetIds = pickAssetIdsForScene(scene, state.assets);
      set({ selectedSceneId: scene.id, selectedAssetIds });
      state.appendLog(
        `Scene "${scene.name}" was applied from local cache because the scene-assets API request failed.`,
        "warning",
      );
      console.error(error);
      state.refreshStats();
    }
  },

  toggleAssetType: (type) => {
    set((state) => ({
      assetTypeVisibility: {
        ...state.assetTypeVisibility,
        [type]: !state.assetTypeVisibility[type],
      },
    }));

    const nextVisible = get().assetTypeVisibility[type] ? "enabled" : "disabled";
    get().appendLog(`${type} category ${nextVisible} in visibility controller.`, "info");
    get().refreshStats();
  },

  setImportanceFilter: (level) => {
    set({ minImportanceFilter: level });
    get().appendLog(
      level === "all"
        ? "Business-rule importance filter cleared."
        : `Business-rule importance filter raised to ${level.toUpperCase()}.`,
      "info",
    );
  },

  toggleBoundingBoxes: () => {
    set((state) => ({ showBoundingBoxes: !state.showBoundingBoxes }));
    get().appendLog(`Bounding proxy debug ${get().showBoundingBoxes ? "enabled" : "disabled"}.`, "info");
  },

  toggleDebugOverlay: () => {
    set((state) => ({ showDebugOverlay: !state.showDebugOverlay }));
    get().appendLog(`Debug overlay ${get().showDebugOverlay ? "enabled" : "disabled"}.`, "info");
  },

  toggleCameraSync: () => {
    set((state) => ({ cameraSyncEnabled: !state.cameraSyncEnabled }));
    get().appendLog(`Compare camera synchronization ${get().cameraSyncEnabled ? "enabled" : "paused"}.`, "info");
  },

  setBufferStrategy: (strategy) => {
    set({ bufferStrategy: strategy });
    get().appendLog(`WebGPU dynamic buffer strategy switched to ${strategy}.`, "info");
  },

  requestAssetFocus: (assetId) => {
    const asset = get().assets.find((item) => item.id === assetId);
    if (!asset) {
      return;
    }

    set({
      focusRequest: {
        assetId,
        requestKey: Date.now(),
      },
    });
    get().appendLog(`Fly-to requested for "${asset.name}".`, "info");
  },

  requestCameraCommand: (type) => {
    set({
      cameraCommand: {
        type,
        requestKey: Date.now(),
      },
    });

    if (type === "reset") {
      get().appendLog("Reset view requested for active hosts.", "info");
    } else if (type === "focus-visible") {
      get().appendLog("Fly-to-visible requested for active hosts.", "info");
    }
  },

  commitRendererStats: (viewId, stats) => {
    set((state) => {
      const loadedAssetCount = selectVisibleAssets(state).length;
      const current = state.rendererStats[viewId];
      const nextSnapshot = {
        ...current,
        ...stats,
        loadedAssetCount,
      };

      const nextHistory = [
        ...state.statHistory[viewId],
        {
          fps: nextSnapshot.fps,
          frameTimeMs: nextSnapshot.frameTimeMs,
          timestamp: Date.now(),
        },
      ].slice(-60);

      return {
        rendererStats: {
          ...state.rendererStats,
          [viewId]: nextSnapshot,
        },
        statHistory: {
          ...state.statHistory,
          [viewId]: nextHistory,
        },
      };
    });
  },

  refreshStats: () => {
    const visibleCount = selectVisibleAssets(get()).length;
    set((state) => {
      const nextStats = { ...state.rendererStats };
      (Object.keys(nextStats) as RendererViewId[]).forEach((viewId) => {
        nextStats[viewId] = {
          ...nextStats[viewId],
          loadedAssetCount: visibleCount,
        };
      });

      return { rendererStats: nextStats };
    });
  },

  toggleAsset: (assetId) => {
    const state = get();
    const targetAsset = state.assets.find((asset) => asset.id === assetId);
    if (!targetAsset) {
      return;
    }

    if (!targetAsset.enabled) {
      state.appendLog(`Asset "${targetAsset.name}" is disabled in the registry.`, "warning");
      return;
    }

    const selectedAssetIds = state.selectedAssetIds.includes(assetId)
      ? state.selectedAssetIds.filter((id) => id !== assetId)
      : [...state.selectedAssetIds, assetId];

    set({ selectedAssetIds, selectedSceneId: null });
    state.appendLog(
      `${selectedAssetIds.includes(assetId) ? "Enabled" : "Hidden"} asset "${targetAsset.name}".`,
      "info",
    );
    state.refreshStats();
  },

  fetchBootstrapData: async () => {
    if (get().isBooting) {
      return;
    }

    set({ isBooting: true });
    get().appendLog("Connecting to backend control plane...", "info");

    try {
      const [assets, scenes, defaultScene, defaultSceneAssets] = await Promise.all([
        fetchAssets(),
        fetchScenes(),
        fetchDefaultScene().catch(() => null),
        fetchDefaultSceneAssets().catch(() => null),
      ]);
      const previousSelection = get().selectedAssetIds;
      const previousScene = get().selectedSceneId;
      const persistedScene = previousScene ? scenes.find((scene) => scene.id === previousScene) ?? null : null;
      const initialScene = persistedScene ?? defaultScene ?? scenes.find((scene) => scene.is_default) ?? null;

      let selectedAssetIds: number[];
      if (persistedScene) {
        const persistedAssets = await fetchSceneAssets(persistedScene.id).catch(() => null);
        selectedAssetIds = persistedAssets?.map((asset) => asset.id)
          ?? pickAssetIdsForScene(persistedScene, assets);
      } else if (defaultScene && defaultSceneAssets) {
        selectedAssetIds = defaultSceneAssets.map((asset) => asset.id);
      } else if (initialScene) {
        selectedAssetIds = pickAssetIdsForScene(initialScene, assets);
      } else if (previousSelection.length > 0) {
        selectedAssetIds = previousSelection.filter((assetId) => assets.some((asset) => asset.id === assetId));
      } else {
        selectedAssetIds = pickFallbackAssetIds(assets);
      }

      set({
        assets,
        scenes,
        selectedSceneId: initialScene?.id ?? null,
        selectedAssetIds,
        isBooting: false,
      });

      get().appendLog(
        `Backend synchronized. Loaded ${assets.length} assets and ${scenes.length} scenes${initialScene ? `; default scene is "${initialScene.name}".` : "."}`,
        "success",
      );
      get().refreshStats();
    } catch (error) {
      set({ isBooting: false });
      get().appendLog(
        "Backend data fetch failed. Check FastAPI server availability on port 8000.",
        "error",
      );
      console.error(error);
    }
  },
}));


export function selectSceneAssets(
  state: Pick<AppState, "assets" | "minImportanceFilter" | "selectedAssetIds">,
) {
  return state.assets.filter(
    (asset) =>
      state.selectedAssetIds.includes(asset.id) &&
      (state.minImportanceFilter === "all"
        || IMPORTANCE_ORDER[asset.importance_level] >= IMPORTANCE_ORDER[state.minImportanceFilter]),
  );
}
