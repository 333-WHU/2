import { getSceneModeConfig } from "../../core/cesium";
import {
  selectPrimaryStat,
  selectPrimaryStatHistory,
  useAppStore,
} from "../../store/useAppStore";


function ratio(value: number, max: number) {
  return `${Math.min(100, Math.max(6, (value / max) * 100))}%`;
}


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


export function PerformancePanel() {
  const activeMode = useAppStore((state) => state.activeMode);
  const stat = useAppStore(selectPrimaryStat);
  const history = useAppStore(selectPrimaryStatHistory);
  const assetTypeVisibility = useAppStore((state) => state.assetTypeVisibility);
  const minImportanceFilter = useAppStore((state) => state.minImportanceFilter);
  const showDebugOverlay = useAppStore((state) => state.showDebugOverlay);
  const config = getSceneModeConfig(activeMode);
  const fpsSeries = history.map((point) => point.fps);
  const frameSeries = history.map((point) => point.frameTimeMs);
  const fpsPolyline = buildPolyline(fpsSeries, Math.max(60, ...fpsSeries, 1), 60);
  const framePolyline = buildPolyline(frameSeries, Math.max(33, ...frameSeries, 1), 60);
  const visibleCapacity = Math.max(1, stat.visibleListCapacity);
  const visibleFillRatio = `${Math.min(100, (stat.visibleCount / visibleCapacity) * 100).toFixed(1)}%`;

  return (
    <section className="panel-surface overflow-hidden p-5">
      <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="panel-heading">性能面板</p>
          <h3 className="section-title">{config.title} 运行统计</h3>
          <p className="mt-2 max-w-5xl text-sm leading-7 text-slate-400">
            Cesium 负责地理底座，下面的统计重点展示自研优化层，包括剔除、规则过滤、LOD、压缩、批处理、缓存和动态缓冲更新。
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="metric-label">当前运行时</p>
            <div className="mt-1 text-lg text-white">{stat.runtime.toUpperCase()}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="metric-label">调试浮层</p>
            <div className="mt-1 text-lg text-white">{showDebugOverlay ? "开启" : "关闭"}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="metric-label">类型筛选</p>
            <div className="mt-1 text-lg text-white">{Object.values(assetTypeVisibility).filter(Boolean).length}/4</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="metric-label">重要性阈值</p>
            <div className="mt-1 text-lg text-white">{minImportanceFilter === "all" ? "全部" : minImportanceFilter}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <section className="space-y-4 rounded-[24px] border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="panel-heading">最近 60 帧</p>
              <h4 className="mt-2 font-display text-2xl text-white">性能走势</h4>
            </div>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">滚动窗口</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
                <span>FPS</span>
                <span>{fpsSeries.length} 个样本</span>
              </div>
              <svg viewBox="0 0 100 60" className="mt-3 h-20 w-full">
                <polyline fill="none" stroke="rgba(109,229,255,0.95)" strokeWidth="2" points={fpsPolyline} />
              </svg>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
                <span>帧时间</span>
                <span>ms</span>
              </div>
              <svg viewBox="0 0 100 60" className="mt-3 h-20 w-full">
                <polyline fill="none" stroke="rgba(255,193,88,0.95)" strokeWidth="2" points={framePolyline} />
              </svg>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">FPS</p>
              <div className="metric-value mt-2">{stat.fps}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">帧时间</p>
              <div className="metric-value mt-2">{stat.frameTimeMs} ms</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">GPU 时间</p>
              <div className="metric-value mt-2">{stat.gpuTimeMs} ms</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">CPU 调度</p>
              <div className="metric-value mt-2">{stat.cpuScheduleTimeMs} ms</div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-[24px] border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="panel-heading">管线健康</p>
              <h4 className="mt-2 font-display text-2xl text-white">运行概览</h4>
            </div>
            <span className="rounded-full border border-lab-400/30 bg-lab-400/10 px-3 py-1 font-mono text-xs uppercase text-lab-300">
              {stat.bufferStrategy}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-sm text-slate-300">
                <span>CPU 时间</span>
                <span>{stat.cpuTimeMs} ms</span>
              </div>
              <div className="metric-bar mt-2"><span style={{ width: ratio(stat.cpuTimeMs, 18) }} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between text-sm text-slate-300">
                <span>GPU 时间</span>
                <span>{stat.gpuTimeMs} ms</span>
              </div>
              <div className="metric-bar mt-2"><span style={{ width: ratio(stat.gpuTimeMs, 18) }} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between text-sm text-slate-300">
                <span>内存占用</span>
                <span>{stat.memoryMb} MB</span>
              </div>
              <div className="metric-bar mt-2"><span style={{ width: ratio(stat.memoryMb, 96) }} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between text-sm text-slate-300">
                <span>可见列表填充</span>
                <span>{visibleFillRatio}</span>
              </div>
              <div className="metric-bar mt-2"><span style={{ width: visibleFillRatio }} /></div>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
