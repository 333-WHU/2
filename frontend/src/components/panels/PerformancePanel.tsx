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

function SummaryChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <span className="text-slate-400">{label}</span>
      <span className="ml-2 text-white">{value}</span>
    </div>
  );
}

function MetricTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <p className="metric-label">{label}</p>
      <div className="metric-value mt-2">{value}</div>
    </div>
  );
}

export function PerformancePanel() {
  const activeMode = useAppStore((state) => state.activeMode);
  const stat = useAppStore(selectPrimaryStat);
  const history = useAppStore(selectPrimaryStatHistory);
  const showDebugOverlay = useAppStore((state) => state.showDebugOverlay);
  const config = getSceneModeConfig(activeMode);
  const fpsSeries = history.map((point) => point.fps);
  const frameSeries = history.map((point) => point.frameTimeMs);
  const fpsPolyline = buildPolyline(fpsSeries, Math.max(60, ...fpsSeries, 1), 60);
  const framePolyline = buildPolyline(frameSeries, Math.max(33, ...frameSeries, 1), 60);
  const visibleCapacity = Math.max(1, stat.visibleListCapacity);
  const visibleFillRatio = `${Math.min(100, (stat.visibleCount / visibleCapacity) * 100).toFixed(1)}%`;

  return (
    <section className="panel-surface relative overflow-hidden p-5 md:p-6">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.05] to-transparent" />
        <div className="absolute left-12 top-10 h-24 w-24 rounded-full bg-cyan-200/[0.08] blur-3xl" />
      </div>

      <div className="relative flex flex-col gap-5 border-b border-white/10 pb-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="panel-heading">性能面板</p>
            <h3 className="mt-2 font-display text-3xl text-white">{config.title} 运行统计</h3>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-400">
              保留核心帧率、调度与管线健康数据，突出当前模式下最重要的运行态势。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SummaryChip label="运行时" value={stat.runtime.toUpperCase()} />
            <SummaryChip label="调试浮层" value={showDebugOverlay ? "开启" : "关闭"} />
            <SummaryChip label="已挂载模型" value={`${stat.loadedAssetCount}`} />
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MetricTile label="FPS" value={stat.fps} />
          <MetricTile label="帧时间" value={`${stat.frameTimeMs} ms`} />
          <MetricTile label="GPU 时间" value={`${stat.gpuTimeMs} ms`} />
          <MetricTile label="CPU 调度" value={`${stat.cpuScheduleTimeMs} ms`} />
        </div>
      </div>

      <div className="relative mt-5 grid gap-4 xl:grid-cols-[1.25fr_0.95fr]">
        <section className="panel-card space-y-5 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="panel-heading">最近 60 帧</p>
              <h4 className="mt-2 font-display text-2xl text-white">性能走势</h4>
            </div>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">滚动窗口</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid-backdrop rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
                <span>FPS</span>
                <span>{fpsSeries.length} 个样本</span>
              </div>
              <svg viewBox="0 0 100 60" className="mt-4 h-24 w-full">
                <polyline fill="none" stroke="rgba(109,229,255,0.95)" strokeWidth="2.5" points={fpsPolyline} />
              </svg>
            </div>

            <div className="grid-backdrop rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
                <span>帧时间</span>
                <span>ms</span>
              </div>
              <svg viewBox="0 0 100 60" className="mt-4 h-24 w-full">
                <polyline fill="none" stroke="rgba(255,193,88,0.95)" strokeWidth="2.5" points={framePolyline} />
              </svg>
            </div>
          </div>
        </section>

        <section className="panel-card space-y-5 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="panel-heading">管线健康</p>
              <h4 className="mt-2 font-display text-2xl text-white">运行概览</h4>
            </div>
            <span className="rounded-full border border-lab-400/30 bg-lab-400/10 px-3 py-1 font-mono text-xs uppercase text-lab-300">
              {stat.bufferStrategy}
            </span>
          </div>

          <div className="space-y-4 rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">对象数</p>
              <div className="mt-2 font-display text-2xl text-white">{stat.objectCount}</div>
            </div>
            <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
              <p className="metric-label">绘制调用</p>
              <div className="mt-2 font-display text-2xl text-white">{stat.drawCalls}</div>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
