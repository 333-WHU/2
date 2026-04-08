import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cartesian3,
  Color,
  Math as CesiumMath,
  Viewer,
} from "cesium";

import type {
  Asset,
  BufferStrategy,
  CameraCommand,
  ImportanceLevel,
  LogLevel,
  Mode,
  RendererProfile,
  RendererRuntime,
  RendererViewId,
} from "../../app/types";
import { useAppStore } from "../../store/useAppStore";
import { buildTestObjectSet } from "../rendering/TestObjectFactory";
import type { RendererDebugOptions, RendererFrameStats, RendererRuleOptions } from "../rendering/types";
import { RendererCore } from "../webgpu";
import { WebGLRenderer } from "../webgl";
import { AssetVisibilityController } from "./AssetVisibilityController";
import { ensureCesiumConfigured } from "./cesiumSetup";


interface CesiumSceneHostProps {
  profile: RendererProfile;
  mountedAssets: Asset[];
  overlayAssets: Asset[];
  focusRequestKey: number;
  focusAssetId: number | null;
  cameraCommand: CameraCommand | null;
  onViewerReady?: (viewId: RendererViewId, viewer: Viewer | null) => void;
  onLog: (message: string, level?: LogLevel) => void;
}

interface OverlayRenderer {
  setDataset: (objects: ReturnType<typeof buildTestObjectSet>) => void;
  setDebugOptions: (debugOptions: RendererDebugOptions) => void;
  start: () => void;
  destroy: () => void;
  setBufferStrategy?: (strategy: BufferStrategy) => void;
}


function supportsWebGL() {
  if (typeof document === "undefined") {
    return false;
  }

  const canvas = document.createElement("canvas");
  return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
}


function resolveModeFromViewId(viewId: RendererViewId): Mode {
  if (viewId === "compare-left" || viewId === "compare-right") {
    return "compare";
  }

  return viewId === "webgpu-main" ? "webgpu" : "webgl";
}


function importanceThreshold(level: ImportanceLevel | "all") {
  switch (level) {
    case "critical":
      return 0.9;
    case "high":
      return 0.65;
    case "medium":
      return 0.4;
    case "low":
      return 0.2;
    case "all":
    default:
      return 0;
  }
}


function buildRuleOptions(
  assetTypeVisibility: Record<Asset["type"], boolean>,
  minImportanceFilter: ImportanceLevel | "all",
): RendererRuleOptions {
  let typeMask = 0;
  if (assetTypeVisibility.terrain) {
    typeMask |= 1 << 0;
  }
  if (assetTypeVisibility.imagery) {
    typeMask |= 1 << 1;
  }
  if (assetTypeVisibility["3dtiles"]) {
    typeMask |= 1 << 2;
  }
  if (assetTypeVisibility.model) {
    typeMask |= 1 << 3;
  }

  return {
    typeMask,
    minImportance: importanceThreshold(minImportanceFilter),
    minImportanceLabel: minImportanceFilter,
  };
}


export function CesiumSceneHost({
  profile,
  mountedAssets,
  overlayAssets,
  focusRequestKey,
  focusAssetId,
  cameraCommand,
  onViewerReady,
  onLog,
}: CesiumSceneHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const controllerRef = useRef<AssetVisibilityController | null>(null);
  const rendererRef = useRef<OverlayRenderer | null>(null);
  const effectiveRuntimeRef = useRef<RendererRuntime>(profile.runtime);
  const showBoundingBoxes = useAppStore((state) => state.showBoundingBoxes);
  const showDebugOverlay = useAppStore((state) => state.showDebugOverlay);
  const assetTypeVisibility = useAppStore((state) => state.assetTypeVisibility);
  const minImportanceFilter = useAppStore((state) => state.minImportanceFilter);
  const bufferStrategy = useAppStore((state) => state.bufferStrategy);
  const rendererStats = useAppStore((state) => state.rendererStats[profile.id]);
  const commitRendererStats = useAppStore((state) => state.commitRendererStats);
  const [hostWarning, setHostWarning] = useState<string | null>(null);
  const [rendererWarning, setRendererWarning] = useState<string | null>(null);
  const [hostRevision, setHostRevision] = useState(0);
  const ruleOptions = useMemo(
    () => buildRuleOptions(assetTypeVisibility, minImportanceFilter),
    [assetTypeVisibility, minImportanceFilter],
  );

  useEffect(() => {
    const container = containerRef.current;
    let disposed = false;

    if (!supportsWebGL()) {
      const message = "当前浏览器不支持 WebGL，已跳过 Cesium 场景初始化。";
      setHostWarning(message);
      onLog(message, "warning");
      return;
    }

    if (!container) {
      return;
    }

    setHostWarning(null);
    ensureCesiumConfigured();

    const viewer = new Viewer(container, {
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      fullscreenButton: false,
      navigationHelpButton: false,
      selectionIndicator: false,
      infoBox: false,
      shouldAnimate: true,
    });

    viewerRef.current = viewer;
    onViewerReady?.(profile.id, viewer);
    setHostRevision((value) => value + 1);

    viewer.imageryLayers.removeAll(true);

    viewer.scene.globe.depthTestAgainstTerrain = true;
    viewer.scene.globe.enableLighting = true;
    viewer.scene.globe.baseColor = Color.fromCssColorString("#08111d");
    viewer.scene.screenSpaceCameraController.inertiaSpin = 0.7;
    viewer.scene.screenSpaceCameraController.inertiaTranslate = 0.7;
    viewer.scene.screenSpaceCameraController.inertiaZoom = 0.6;

    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(121.4737, 31.2304, 2200000),
      orientation: {
        heading: CesiumMath.toRadians(0),
        pitch: CesiumMath.toRadians(-55),
        roll: 0,
      },
      duration: 0,
    });

    controllerRef.current = new AssetVisibilityController(viewer, (message, level = "info") => {
      onLog(`[${profile.title}] ${message}`, level);
    });

    return () => {
      disposed = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
      controllerRef.current?.destroy();
      controllerRef.current = null;
      onViewerReady?.(profile.id, null);

      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
      }

      viewerRef.current = null;
      setHostRevision((value) => value + 1);
    };
  }, [onLog, onViewerReady, profile.id, profile.title]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const canvas = overlayCanvasRef.current;
    if (!viewer || !canvas) {
      return;
    }

    rendererRef.current?.destroy();
    rendererRef.current = null;

    const debugOptions: RendererDebugOptions = {
      showBoundingBoxes,
      debugLodColors: true,
      emitConsoleLogs: profile.debugOverlay,
      overlayEnabled: showDebugOverlay,
      rules: ruleOptions,
    };

    const handleStats = (
      viewId: RendererViewId,
      stats: RendererFrameStats & { bufferStrategy: BufferStrategy },
    ) => {
      commitRendererStats(viewId, {
        ...stats,
        runtime: effectiveRuntimeRef.current,
        mode: resolveModeFromViewId(viewId),
      });
    };

    const rendererLog = (message: string, level: LogLevel = "info") => {
      onLog(`[${profile.title}] ${message}`, level);
    };

    const createWebGlRenderer = () => new WebGLRenderer({
      canvas,
      viewer,
      viewId: profile.id,
      debugOptions,
      onStats: handleStats,
      onLog: rendererLog,
    });

    let renderer: OverlayRenderer;
    let rendererWarningMessage: string | null = null;

    try {
      if (profile.runtime === "webgpu" && RendererCore.isSupported()) {
        effectiveRuntimeRef.current = "webgpu";
        renderer = new RendererCore({
          canvas,
          viewer,
          viewId: profile.id,
          debugOptions,
          bufferStrategy,
          onStats: handleStats,
          onLog: rendererLog,
        });
      } else {
        if (profile.runtime === "webgpu") {
          rendererWarningMessage = "当前浏览器不可用 WebGPU，覆盖层已自动回退到 WebGL 基线路径。";
          rendererLog(rendererWarningMessage, "warning");
        }
        effectiveRuntimeRef.current = "webgl";
        renderer = createWebGlRenderer();
      }
    } catch (error) {
      effectiveRuntimeRef.current = "webgl";
      rendererWarningMessage = "WebGPU 初始化失败，覆盖层已回退到 WebGL 基线路径。";
      rendererLog(rendererWarningMessage, "warning");
      console.error(error);
      renderer = createWebGlRenderer();
    }

    rendererRef.current = renderer;
    renderer.setDataset(buildTestObjectSet(overlayAssets));
    renderer.setDebugOptions(debugOptions);
    renderer.setBufferStrategy?.(bufferStrategy);
    renderer.start();
    setRendererWarning(rendererWarningMessage);
    commitRendererStats(profile.id, { runtime: effectiveRuntimeRef.current });

    return () => {
      renderer.destroy();
      if (rendererRef.current === renderer) {
        rendererRef.current = null;
      }
    };
  }, [bufferStrategy, commitRendererStats, hostRevision, onLog, overlayAssets, profile.debugOverlay, profile.id, profile.runtime, profile.title, ruleOptions, showBoundingBoxes, showDebugOverlay]);

  useEffect(() => {
    if (!controllerRef.current) {
      return;
    }

    void controllerRef.current.applyAssets(mountedAssets);
  }, [mountedAssets]);

  useEffect(() => {
    if (!rendererRef.current) {
      return;
    }

    rendererRef.current.setDataset(buildTestObjectSet(overlayAssets));
  }, [overlayAssets]);

  useEffect(() => {
    if (!rendererRef.current) {
      return;
    }

    rendererRef.current.setDebugOptions({
      showBoundingBoxes,
      debugLodColors: true,
      emitConsoleLogs: profile.debugOverlay,
      overlayEnabled: showDebugOverlay,
      rules: ruleOptions,
    });
  }, [profile.debugOverlay, ruleOptions, showBoundingBoxes, showDebugOverlay]);

  useEffect(() => {
    rendererRef.current?.setBufferStrategy?.(bufferStrategy);
  }, [bufferStrategy]);

  useEffect(() => {
    if (!controllerRef.current || !focusAssetId) {
      return;
    }

    void controllerRef.current.flyToAsset(focusAssetId);
  }, [focusAssetId, focusRequestKey]);

  useEffect(() => {
    if (!controllerRef.current || !cameraCommand) {
      return;
    }

    if (cameraCommand.type === "reset") {
      controllerRef.current.resetView();
      return;
    }

    if (cameraCommand.type === "focus-visible") {
      void controllerRef.current.flyToVisibleAssets(mountedAssets);
    }
  }, [cameraCommand, mountedAssets]);

  const cameraHome = () => {
    viewerRef.current?.camera.flyHome(1.4);
  };

  const cameraNorth = () => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }

    const destination = viewer.camera.positionWC.clone();
    viewer.camera.flyTo({
      destination,
      orientation: {
        heading: 0,
        pitch: viewer.camera.pitch,
        roll: 0,
      },
      duration: 0.9,
    });
  };

  const cameraOblique = () => {
    viewerRef.current?.camera.flyTo({
      destination: Cartesian3.fromDegrees(121.4737, 31.2304, 5800),
      orientation: {
        heading: CesiumMath.toRadians(8),
        pitch: CesiumMath.toRadians(-32),
        roll: 0,
      },
      duration: 1.4,
    });
  };

  const warning = hostWarning ?? rendererWarning;
  const runtimeBadge = effectiveRuntimeRef.current === profile.runtime
    ? profile.runtime
    : `${profile.runtime} -> ${effectiveRuntimeRef.current}`;

  return (
    <div className="relative h-full overflow-hidden rounded-[28px] border border-white/10 bg-black/25">
      <div ref={containerRef} className="cesium-host h-full min-h-[560px] w-full" />
      <canvas ref={overlayCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/30" />

      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-white/10 bg-black/55 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white/85 backdrop-blur-md">
          {runtimeBadge}
        </span>
        <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-100 backdrop-blur-md">
          {showDebugOverlay ? "调试浮层开启" : "调试浮层关闭"}
        </span>
      </div>

      <div className="absolute left-4 top-16 max-w-sm rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur-md">
        <p className="font-display text-lg text-white">{profile.title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-300">{profile.subtitle}</p>
      </div>

      {showDebugOverlay && !hostWarning ? (
        <div className="pointer-events-none absolute right-4 top-16 max-w-sm rounded-2xl border border-cyan-400/20 bg-slate-950/70 px-4 py-4 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <p className="panel-heading">覆盖层遥测</p>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-200">
              {rendererStats.bufferStrategy}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm text-slate-200">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="metric-label">对象数</p>
              <div className="mt-1 text-lg text-white">{rendererStats.objectCount}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="metric-label">可见数</p>
              <div className="mt-1 text-lg text-white">{rendererStats.visibleCount}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="metric-label">规则过滤</p>
              <div className="mt-1 text-sm text-white">{rendererStats.hiddenByRulesCount}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="metric-label">LOD 0/1/2</p>
              <div className="mt-1 text-sm text-white">
                {rendererStats.lod0Count} / {rendererStats.lod1Count} / {rendererStats.lod2Count}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="absolute bottom-4 left-4 flex flex-wrap gap-2">
        <button type="button" className="toolbar-button pointer-events-auto" onClick={cameraHome}>
          主页视角
        </button>
        <button type="button" className="toolbar-button pointer-events-auto" onClick={cameraNorth}>
          正北朝向
        </button>
        <button type="button" className="toolbar-button pointer-events-auto" onClick={cameraOblique}>
          斜视角
        </button>
      </div>

      {warning ? (
        <div className="absolute right-4 bottom-4 max-w-sm rounded-2xl border border-amber-400/25 bg-amber-400/12 px-4 py-3 text-sm leading-6 text-amber-50 backdrop-blur-md">
          {warning}
        </div>
      ) : null}
    </div>
  );
}
