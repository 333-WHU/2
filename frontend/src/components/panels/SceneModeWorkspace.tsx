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

function average(values: number[]) {
  if (!values.length) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatMetricValue(value: number, unit: string, digits = 1) {
  if (!Number.isFinite(value) || value <= 0) {
    return `-- ${unit}`.trim();
  }

  return `${value.toFixed(digits)} ${unit}`.trim();
}

function getComparisonDelta({
  baseline,
  candidate,
  higherIsBetter,
}: {
  baseline: number;
  candidate: number;
  higherIsBetter: boolean;
}) {
  if (!Number.isFinite(baseline) || !Number.isFinite(candidate) || baseline <= 0 || candidate <= 0) {
    return null;
  }

  const percent = higherIsBetter
    ? ((candidate - baseline) / baseline) * 100
    : ((baseline - candidate) / baseline) * 100;
  const ratio = higherIsBetter ? candidate / baseline : baseline / candidate;

  return {
    percent,
    ratio,
    improved: percent >= 0,
  };
}

function ComparisonDeltaBadge({
  baseline,
  candidate,
  higherIsBetter,
  label,
}: {
  baseline: number;
  candidate: number;
  higherIsBetter: boolean;
  label: string;
}) {
  const delta = getComparisonDelta({ baseline, candidate, higherIsBetter });

  if (!delta) {
    return (
      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs uppercase tracking-[0.16em] text-slate-400">
        等待数据
      </span>
    );
  }

  return (
    <span
      className={`rounded-full border px-3 py-1 text-xs uppercase tracking-[0.16em] ${
        delta.improved
          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
          : "border-rose-400/30 bg-rose-400/10 text-rose-100"
      }`}
    >
      {delta.improved ? `${label} ${delta.percent.toFixed(1)}%` : `${label} 落后 ${Math.abs(delta.percent).toFixed(1)}%`}
    </span>
  );
}

function CompareEfficiencyCard({
  title,
  description,
  baseline,
  candidate,
  unit,
  higherIsBetter,
  digits = 1,
}: {
  title: string;
  description: string;
  baseline: number;
  candidate: number;
  unit: string;
  higherIsBetter: boolean;
  digits?: number;
}) {
  const delta = getComparisonDelta({ baseline, candidate, higherIsBetter });

  return (
    <article className="panel-card flex h-full flex-col justify-between gap-4 p-5">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="panel-heading">效率对比</p>
            <h4 className="mt-2 font-display text-xl text-white">{title}</h4>
          </div>
          <ComparisonDeltaBadge
            baseline={baseline}
            candidate={candidate}
            higherIsBetter={higherIsBetter}
            label={higherIsBetter ? "提升" : "下降"}
          />
        </div>
        <p className="text-sm leading-6 text-slate-400">{description}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
          <p className="metric-label">WebGL 基线</p>
          <div className="mt-2 font-display text-2xl text-white">{formatMetricValue(baseline, unit, digits)}</div>
        </div>
        <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
          <p className="metric-label">WebGPU 当前</p>
          <div className="mt-2 font-display text-2xl text-white">{formatMetricValue(candidate, unit, digits)}</div>
        </div>
      </div>

      <div className="rounded-[24px] border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
        {delta ? (
          <>
            WebGPU 相比 WebGL
            {delta.improved ? ` ${higherIsBetter ? "提升" : "降低"} ` : " 反向波动 "}
            <span className="font-medium text-white">{Math.abs(delta.percent).toFixed(1)}%</span>
            ，约为
            <span className="font-medium text-white"> {delta.ratio.toFixed(2)}x</span>
            {higherIsBetter ? " 效率" : " 时间压缩"}。
          </>
        ) : (
          "等待左右两侧产生稳定统计数据后再显示收益。"
        )}
      </div>
    </article>
  );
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
    <div className="panel-card space-y-5 p-5">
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
        <div className="grid-backdrop rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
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

        <div className="grid-backdrop rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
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
    <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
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
    <article className="panel-surface relative overflow-hidden p-3">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.05] to-transparent" />
      <div className="relative mb-3 flex items-center justify-between px-2">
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
        className={`display-viewport relative ${heightClass} overflow-hidden rounded-[28px] border border-white/10 bg-black/35 shadow-[0_30px_60px_-36px_rgba(0,0,0,0.95)]`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="pointer-events-none absolute inset-0 z-10 rounded-[28px] border border-white/[0.04]" />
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
      className={`toolbar-button ${active ? "border-lab-400/50 bg-lab-400/[0.12] text-white" : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]"}`}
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

function CompareEfficiencyPanel({
  webglStats,
  webgpuStats,
  webglHistory,
  webgpuHistory,
}: {
  webglStats: ReturnType<typeof useAppStore.getState>["rendererStats"]["compare-left"];
  webgpuStats: ReturnType<typeof useAppStore.getState>["rendererStats"]["compare-right"];
  webglHistory: PerformanceHistoryPoint[];
  webgpuHistory: PerformanceHistoryPoint[];
}) {
  const averagedWebglFps = average(webglHistory.map((point) => point.fps)) || webglStats.fps;
  const averagedWebgpuFps = average(webgpuHistory.map((point) => point.fps)) || webgpuStats.fps;
  const averagedWebglFrameTime = average(webglHistory.map((point) => point.frameTimeMs)) || webglStats.frameTimeMs;
  const averagedWebgpuFrameTime = average(webgpuHistory.map((point) => point.frameTimeMs)) || webgpuStats.frameTimeMs;
  const fpsDelta = getComparisonDelta({
    baseline: averagedWebglFps,
    candidate: averagedWebgpuFps,
    higherIsBetter: true,
  });
  const frameDelta = getComparisonDelta({
    baseline: averagedWebglFrameTime,
    candidate: averagedWebgpuFrameTime,
    higherIsBetter: false,
  });

  return (
    <section className="panel-surface p-5 md:p-6">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="panel-heading">收益摘要</p>
          <h4 className="mt-2 font-display text-2xl text-white">WebGPU 相比 WebGL 的提升效率</h4>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
            基于当前同场景、同模型集、同视角下的实时统计，直接展示 WebGPU 优化链路相对 WebGL 基线的吞吐收益。
          </p>
        </div>
        <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
          {fpsDelta && frameDelta
            ? `平均 FPS ${fpsDelta.improved ? "+" : ""}${fpsDelta.percent.toFixed(1)}%，帧时间 ${frameDelta.improved ? "-" : "+"}${Math.abs(frameDelta.percent).toFixed(1)}%`
            : "等待两侧统计数据稳定后显示总体收益"}
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
        <CompareEfficiencyCard
          title="平均 FPS"
          description="使用最近 60 帧滚动窗口的平均帧率，减少瞬时波动对结论的干扰。"
          baseline={averagedWebglFps}
          candidate={averagedWebgpuFps}
          unit="FPS"
          higherIsBetter
        />
        <CompareEfficiencyCard
          title="平均帧时间"
          description="帧时间越低越好，直接反映每帧完成同样展示工作所需的时间成本。"
          baseline={averagedWebglFrameTime}
          candidate={averagedWebgpuFrameTime}
          unit="ms"
          higherIsBetter={false}
        />
        <CompareEfficiencyCard
          title="GPU 时间"
          description="比较 GPU 端完成本帧主要工作所需的时间，观察优化链路对图形管线压力的影响。"
          baseline={webglStats.gpuTimeMs}
          candidate={webgpuStats.gpuTimeMs}
          unit="ms"
          higherIsBetter={false}
        />
        <CompareEfficiencyCard
          title="CPU 调度"
          description="对比 CPU 侧调度成本，判断 WebGPU 是否把更多工作转移到更高效的 GPU 路径。"
          baseline={webglStats.cpuScheduleTimeMs}
          candidate={webgpuStats.cpuScheduleTimeMs}
          unit="ms"
          higherIsBetter={false}
        />
      </div>
    </section>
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
    const webglStats = rendererStats["compare-left"];
    const webgpuStats = rendererStats["compare-right"];
    const webglHistory = statHistory["compare-left"];
    const webgpuHistory = statHistory["compare-right"];

    return (
      <section className="flex min-h-[840px] flex-col gap-5">
        <div className="panel-surface relative overflow-hidden p-5 md:p-6">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-transparent via-white/6 to-transparent" />
            <div className="absolute right-8 top-4 h-24 w-24 rounded-full bg-lab-400/10 blur-3xl" />
          </div>
          <div className="relative">
            <p className="panel-heading">实时场景宿主</p>
          </div>
          <div className="relative mt-3 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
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

        <CompareEfficiencyPanel
          webglStats={webglStats}
          webgpuStats={webgpuStats}
          webglHistory={webglHistory}
          webgpuHistory={webgpuHistory}
        />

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
    <section className="panel-surface relative overflow-hidden p-5 md:p-6">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.05] to-transparent" />
        <div className="absolute right-8 top-8 h-24 w-24 rounded-full bg-lab-400/10 blur-3xl" />
      </div>

      <div className="relative flex flex-col gap-5 border-b border-white/10 pb-5">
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

      <div className="relative mt-5">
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

      <div className="relative mt-5">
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
