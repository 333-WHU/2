import { useCallback, useEffect, useRef, useState } from "react";
import type { Viewer } from "cesium";
import { useShallow } from "zustand/react/shallow";

import type { Mode, RendererViewId } from "../../app/types";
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


function CompareStatCard({
  title,
  fps,
  drawCalls,
  loadedAssetCount,
  visibleCount,
  hiddenByRulesCount,
  runtime,
  strategy,
}: {
  title: string;
  fps: number;
  drawCalls: number;
  loadedAssetCount: number;
  visibleCount: number;
  hiddenByRulesCount: number;
  runtime: string;
  strategy: string;
}) {
  return (
    <div className="panel-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="panel-heading">{title}</p>
          <div className="mt-2 font-display text-2xl text-white">{fps} FPS</div>
        </div>
        <span className="rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
          {runtime}
        </span>
      </div>
      <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-lab-300">{strategy}</div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-300">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
          <p className="metric-label">绘制调用</p>
          <div className="mt-1 text-lg text-white">{drawCalls}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
          <p className="metric-label">已挂载</p>
          <div className="mt-1 text-lg text-white">{loadedAssetCount}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
          <p className="metric-label">当前可见</p>
          <div className="mt-1 text-lg text-white">{visibleCount}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
          <p className="metric-label">规则过滤</p>
          <div className="mt-1 text-lg text-white">{hiddenByRulesCount}</div>
        </div>
      </div>
    </div>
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
      className={`toolbar-button ${active ? "border-lab-400/50 bg-lab-400/12 text-white" : "border-white/10 bg-white/[0.04] text-slate-300"}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function SceneModeWorkspace({ mode }: { mode: Mode }) {
  const mountedAssets = useAppStore(useShallow(selectVisibleAssets));
  const overlayAssets = useAppStore(useShallow(selectOverlayAssets));
  const rendererStats = useAppStore((state) => state.rendererStats);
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

  const toolBar = (
    <div className="panel-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div>
        <p className="panel-heading">下方工具栏</p>
        <p className="text-sm text-slate-400">将调试与视角控制收到底部，保留更大的主画面区域。</p>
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

  if (config.compare) {
    return (
      <section className="flex min-h-[820px] flex-col gap-4">
        <div className="grid gap-4 xl:grid-cols-2">
          {config.rendererViews.map((profile) => {
            const stats = rendererStats[profile.id];
            return (
              <CompareStatCard
                key={profile.id}
                title={profile.title}
                fps={stats.fps}
                drawCalls={stats.drawCalls}
                loadedAssetCount={stats.loadedAssetCount}
                visibleCount={stats.visibleCount}
                hiddenByRulesCount={stats.hiddenByRulesCount}
                runtime={stats.runtime}
                strategy={stats.bufferStrategy}
              />
            );
          })}
        </div>

        <div className="grid flex-1 gap-4 xl:grid-cols-2">
          {config.rendererViews.map((profile) => (
            <div key={profile.id} className="panel-card min-h-[720px] p-3">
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
            </div>
          ))}
        </div>

        {toolBar}
      </section>
    );
  }

  const singleProfile = config.rendererViews[0];
  const singleStats = rendererStats[singleProfile.id];

  return (
    <section className="panel-card min-h-[860px] p-4">
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="panel-heading">实时场景宿主</p>
          <h3 className="mt-2 font-display text-3xl text-white">{config.title}</h3>
          <p className="mt-2 max-w-4xl text-sm leading-7 text-slate-300">{config.subtitle}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <CompareStatCard
            title="主视图"
            fps={singleStats.fps}
            drawCalls={singleStats.drawCalls}
            loadedAssetCount={singleStats.loadedAssetCount}
            visibleCount={singleStats.visibleCount}
            hiddenByRulesCount={singleStats.hiddenByRulesCount}
            runtime={singleStats.runtime}
            strategy={singleStats.bufferStrategy}
          />
          <div className="panel-card p-4">
            <p className="metric-label">对象数</p>
            <div className="mt-2 font-display text-2xl text-white">{singleStats.objectCount}</div>
          </div>
          <div className="panel-card p-4">
            <p className="metric-label">GPU 时间</p>
            <div className="mt-2 font-display text-2xl text-white">{singleStats.gpuTimeMs} ms</div>
          </div>
          <div className="panel-card p-4">
            <p className="metric-label">CPU 调度</p>
            <div className="mt-2 font-display text-2xl text-white">{singleStats.cpuScheduleTimeMs} ms</div>
          </div>
        </div>
      </div>

      <div className="min-h-[680px]">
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
      </div>

      <div className="mt-4">{toolBar}</div>
    </section>
  );
}
