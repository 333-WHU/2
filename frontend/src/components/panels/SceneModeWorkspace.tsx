import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import type { Viewer } from "cesium";
import { useShallow } from "zustand/react/shallow";

import type { Mode, PerformanceHistoryPoint, RendererViewId } from "../../app/types";
import {
  CameraSyncController,
  CesiumSceneHost,
  getSceneModeConfig,
} from "../../core/cesium";
import {
  selectOverlayAssets,
  selectVisibleAssets,
  useAppStore,
} from "../../store/useAppStore";


function buildPolyline(values: number[], maxValue: number, height: number) {
  if (!values.length) {
    return "";
  }

  return values
    .map((value, index) => {
      const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 100;
      const y = height - (Math.min(value, maxValue) / maxValue) * height;
      return `${x},${y}`;
    })
    .join(" ");
}

function CompareTrendCard({
  title,
  runtime,
  strategy,
  fps,
  frameTimeMs,
  history,
}: {
  title: string;
  runtime: string;
  strategy: string;
  fps: number;
  frameTimeMs: number;
  history: PerformanceHistoryPoint[];
}) {
  const fpsSeries = history.map((point) => point.fps);
  const frameSeries = history.map((point) => point.frameTimeMs);
  const fpsPolyline = buildPolyline(fpsSeries, Math.max(60, ...fpsSeries, 1), 64);
  const framePolyline = buildPolyline(frameSeries, Math.max(33, ...frameSeries, 1), 64);

  return (
    <div className="panel-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="panel-heading">性能曲线</p>
          <h4 className="mt-2 font-display text-2xl text-white">{title}</h4>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
            {runtime}
          </span>
          <span className="rounded-full border border-lab-400/20 bg-lab-400/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-lab-300">
            {strategy}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm text-white">
            {fps} FPS
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm text-white">
            {frameTimeMs} ms
          </span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
            <span>FPS</span>
            <span>{fpsSeries.length} 个样本</span>
          </div>
          <svg viewBox="0 0 100 64" className="mt-4 h-24 w-full">
            <polyline
              fill="none"
              points={fpsPolyline}
              stroke="rgba(109,229,255,0.95)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
          </svg>
        </div>

        <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
            <span>帧时间</span>
            <span>ms</span>
          </div>
          <svg viewBox="0 0 100 64" className="mt-4 h-24 w-full">
            <polyline
              fill="none"
              points={framePolyline}
              stroke="rgba(255,193,88,0.95)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

function SummaryTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/[0.035] p-4">
      <p className="metric-label">{label}</p>
      <div className="mt-2 font-display text-2xl text-white">{value}</div>
    </div>
  );
}

function SceneViewport({
  title,
  runtime,
  heightClass,
  children,
}: {
  title: string;
  runtime: string;
  heightClass: string;
  children: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [showAction, setShowAction] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleMouseMove = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const triggerHeight = Math.min(132, rect.height * 0.22);
    setShowAction(event.clientY >= rect.bottom - triggerHeight);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setShowAction(false);
  }, []);

  const enterFullscreen = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport?.requestFullscreen) {
      return;
    }

    void viewport.requestFullscreen();
  }, []);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement === viewportRef.current) {
      void document.exitFullscreen();
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = document.fullscreenElement === viewportRef.current;
      setIsFullscreen(active);
      if (!active) {
        setShowAction(false);
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      return;
    }

    const handleKeyDown = () => {
      void document.exitFullscreen();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFullscreen]);

  return (
    <article className="panel-surface overflow-hidden p-3">
      <div className="mb-3 flex items-center justify-between px-2">
        <div>
          <p className="panel-heading">视图窗口</p>
          <h4 className="mt-1 text-lg text-white">{title}</h4>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
          {runtime}
        </span>
      </div>
      <div
        ref={viewportRef}
        className={`display-viewport relative ${heightClass} overflow-hidden rounded-[26px] border border-white/10 bg-black/35`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {children}
        <button
          type="button"
          className={`absolute bottom-4 right-4 z-20 inline-flex min-h-[42px] items-center justify-center rounded-full border border-white/15 bg-slate-950/75 px-4 py-2 text-sm text-white backdrop-blur-md transition duration-200 ${showAction ? "opacity-100" : "pointer-events-none opacity-0"}`}
          onClick={isFullscreen ? exitFullscreen : enterFullscreen}
        >
          {isFullscreen ? "退出全屏" : "全屏显示"}
        </button>
      </div>
    </article>
  );
}

function ToolbarButton({
  active = false,
  onClick,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      className={`toolbar-button ${active ? "border-lab-400/50 bg-lab-400/12 text-white" : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]"}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function SceneToolbar({
  mode,
  cameraSyncEnabled,
  showDebugOverlay,
  showBoundingBoxes,
  toggleCameraSync,
  toggleDebugOverlay,
  toggleBoundingBoxes,
  requestCameraCommand,
}: {
  mode: Mode;
  cameraSyncEnabled: boolean;
  showDebugOverlay: boolean;
  showBoundingBoxes: boolean;
  toggleCameraSync: () => void;
  toggleDebugOverlay: () => void;
  toggleBoundingBoxes: () => void;
  requestCameraCommand: (command: "reset" | "focus-visible") => void;
}) {
  return (
    <div className="panel-card flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <p className="panel-heading">场景控制</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mode === "compare" ? (
          <ToolbarButton active={cameraSyncEnabled} onClick={toggleCameraSync}>
            {cameraSyncEnabled ? "同步视角：开" : "同步视角：关"}
          </ToolbarButton>
        ) : null}
        <ToolbarButton onClick={() => requestCameraCommand("reset")}>重置视角</ToolbarButton>
        <ToolbarButton onClick={() => requestCameraCommand("focus-visible")}>飞行到可见对象</ToolbarButton>
        <ToolbarButton active={showDebugOverlay} onClick={toggleDebugOverlay}>
          {showDebugOverlay ? "调试浮层：开" : "调试浮层：关"}
        </ToolbarButton>
        <ToolbarButton active={showBoundingBoxes} onClick={toggleBoundingBoxes}>
          {showBoundingBoxes ? "包围框：开" : "包围框：关"}
        </ToolbarButton>
      </div>
    </div>
  );
}

export function SceneModeWorkspace({ mode }: { mode: Mode }) {
  const mountedAssets = useAppStore(useShallow(selectVisibleAssets));
  const overlayAssets = useAppStore(useShallow(selectOverlayAssets));
  const rendererStats = useAppStore((state) => state.rendererStats);
  const statHistory = useAppStore((state) => state.statHistory);
  const focusRequest = useAppStore((state) => state.focusRequest);
  const cameraCommand = useAppStore((state) => state.cameraCommand);
  const cameraSyncEnabled = useAppStore((state) => state.cameraSyncEnabled);
  const showBoundingBoxes = useAppStore((state) => state.showBoundingBoxes);
  const showDebugOverlay = useAppStore((state) => state.showDebugOverlay);
  const toggleBoundingBoxes = useAppStore((state) => state.toggleBoundingBoxes);
  const toggleDebugOverlay = useAppStore((state) => state.toggleDebugOverlay);
  const toggleCameraSync = useAppStore((state) => state.toggleCameraSync);
  const requestCameraCommand = useAppStore((state) => state.requestCameraCommand);
  const appendLog = useAppStore((state) => state.appendLog);
  const config = getSceneModeConfig(mode);
  const viewerRegistryRef = useRef<Partial<Record<RendererViewId, Viewer | null>>>({});
  const syncControllerRef = useRef(new CameraSyncController());
  const [viewerRevision, setViewerRevision] = useState(0);

  useEffect(() => {
    if (!config.compare || !cameraSyncEnabled) {
      syncControllerRef.current.destroy();
      return;
    }

    const viewers = config.rendererViews
      .map((profile) => viewerRegistryRef.current[profile.id] ?? null)
      .filter((viewer): viewer is Viewer => Boolean(viewer));

    if (viewers.length === config.rendererViews.length) {
      syncControllerRef.current.connect(viewers);
      appendLog("对比模式已开启视角同步。", "info");
    }

    return () => {
      syncControllerRef.current.destroy();
    };
  }, [appendLog, cameraSyncEnabled, config, viewerRevision]);

  const handleViewerReady = useCallback((viewId: RendererViewId, viewer: Viewer | null) => {
    viewerRegistryRef.current[viewId] = viewer;
    setViewerRevision((value) => value + 1);
  }, []);

  if (config.compare) {
    return (
      <section className="flex min-h-[840px] flex-col gap-5">
        <div className="panel-surface p-5 md:p-6">
          <p className="panel-heading">实时场景宿主</p>
          <div className="mt-3 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h3 className="font-display text-3xl text-white">{config.title}</h3>
              <p className="mt-2 max-w-4xl text-sm leading-7 text-slate-400">{config.subtitle}</p>
            </div>
            <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
              已挂载 {mountedAssets.length} 个模型，双视图同步观测。
            </div>
          </div>
        </div>

        <div className="grid flex-1 gap-5 xl:grid-cols-2">
          {config.rendererViews.map((profile) => (
            <SceneViewport
              key={profile.id}
              title={profile.title}
              runtime={profile.runtime}
              heightClass="h-[720px]"
            >
              <CesiumSceneHost
                profile={profile}
                mountedAssets={mountedAssets}
                overlayAssets={overlayAssets}
                focusAssetId={focusRequest?.assetId ?? null}
                focusRequestKey={focusRequest?.requestKey ?? 0}
                cameraCommand={cameraCommand}
                onLog={appendLog}
                onViewerReady={handleViewerReady}
              />
            </SceneViewport>
          ))}
        </div>

        <section className="panel-surface p-5 md:p-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="panel-heading">渲染曲线</p>
              <h4 className="mt-2 font-display text-2xl text-white">帧率与帧时间变化</h4>
            </div>
            <p className="max-w-2xl text-sm leading-6 text-slate-400">
              将对比统计移到主画面下方，连续观察两条链路最近 60 帧的波动。
            </p>
          </div>
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            {config.rendererViews.map((profile) => {
              const stats = rendererStats[profile.id];
              return (
                <CompareTrendCard
                  key={profile.id}
                  title={profile.title}
                  runtime={stats.runtime}
                  strategy={stats.bufferStrategy}
                  fps={stats.fps}
                  frameTimeMs={stats.frameTimeMs}
                  history={statHistory[profile.id]}
                />
              );
            })}
          </div>
        </section>

        <SceneToolbar
          mode={mode}
          cameraSyncEnabled={cameraSyncEnabled}
          showDebugOverlay={showDebugOverlay}
          showBoundingBoxes={showBoundingBoxes}
          toggleCameraSync={toggleCameraSync}
          toggleDebugOverlay={toggleDebugOverlay}
          toggleBoundingBoxes={toggleBoundingBoxes}
          requestCameraCommand={requestCameraCommand}
        />
      </section>
    );
  }

  const singleProfile = config.rendererViews[0];
  const singleStats = rendererStats[singleProfile.id];

  return (
    <section className="panel-surface overflow-hidden p-5 md:p-6">
      <div className="flex flex-col gap-5 border-b border-white/10 pb-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="panel-heading">实时场景宿主</p>
            <h3 className="mt-2 font-display text-[clamp(2rem,3vw,3rem)] text-white">{config.title}</h3>
            <p className="mt-2 max-w-4xl text-sm leading-7 text-slate-400">{config.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
              运行时：{singleStats.runtime.toUpperCase()}
            </span>
            <span className="rounded-full border border-lab-400/20 bg-lab-400/10 px-4 py-2 font-mono text-sm text-lab-200">
              {singleStats.bufferStrategy}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
              已挂载 {mountedAssets.length} 个模型
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryTile label="主视图 FPS" value={singleStats.fps} />
          <SummaryTile label="对象数" value={singleStats.objectCount} />
          <SummaryTile label="GPU 时间" value={`${singleStats.gpuTimeMs} ms`} />
          <SummaryTile label="CPU 调度" value={`${singleStats.cpuScheduleTimeMs} ms`} />
        </div>
      </div>

      <div className="mt-5">
        <SceneViewport
          title={singleProfile.title}
          runtime={singleProfile.runtime}
          heightClass="h-[700px]"
        >
          <CesiumSceneHost
            profile={singleProfile}
            mountedAssets={mountedAssets}
            overlayAssets={overlayAssets}
            focusAssetId={focusRequest?.assetId ?? null}
            focusRequestKey={focusRequest?.requestKey ?? 0}
            cameraCommand={cameraCommand}
            onLog={appendLog}
            onViewerReady={handleViewerReady}
          />
        </SceneViewport>
      </div>

      <div className="mt-5">
        <SceneToolbar
          mode={mode}
          cameraSyncEnabled={cameraSyncEnabled}
          showDebugOverlay={showDebugOverlay}
          showBoundingBoxes={showBoundingBoxes}
          toggleCameraSync={toggleCameraSync}
          toggleDebugOverlay={toggleDebugOverlay}
          toggleBoundingBoxes={toggleBoundingBoxes}
          requestCameraCommand={requestCameraCommand}
        />
      </div>
    </section>
  );
}
