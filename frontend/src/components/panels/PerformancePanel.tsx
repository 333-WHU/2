import { useShallow } from "zustand/react/shallow";

import { getSceneModeConfig } from "../../core/cesium";
import {
  selectPrimaryStat,
  selectPrimaryStatHistory,
  selectVisibleAssets,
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
  const visibleAssets = useAppStore(useShallow(selectVisibleAssets));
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

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <section className="space-y-3 rounded-[24px] border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between">
            <p className="panel-heading">可见性统计</p>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">实时</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">对象数</p><div className="mt-2 font-display text-2xl text-white">{stat.objectCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">绘制调用</p><div className="mt-2 font-display text-2xl text-white">{stat.drawCalls}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">可见对象</p><div className="mt-2 font-display text-2xl text-white">{stat.visibleCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">剔除对象</p><div className="mt-2 font-display text-2xl text-white">{stat.culledCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">规则过滤</p><div className="mt-2 font-display text-2xl text-white">{stat.hiddenByRulesCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">压缩率</p><div className="mt-2 font-display text-2xl text-white">{stat.compactionRatio}%</div></div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3"><p className="metric-label">LOD 0</p><div className="mt-1 text-lg text-white">{stat.lod0Count}</div></div>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-3"><p className="metric-label">LOD 1</p><div className="mt-1 text-lg text-white">{stat.lod1Count}</div></div>
            <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3"><p className="metric-label">LOD 2</p><div className="mt-1 text-lg text-white">{stat.lod2Count}</div></div>
          </div>
        </section>

        <section className="space-y-3 rounded-[24px] border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between">
            <p className="panel-heading">批处理与缓冲区</p>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">每帧</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">更新字节数</p><div className="mt-2 font-display text-2xl text-white">{stat.bufferUpdateBytes}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">脏区字节数</p><div className="mt-2 font-display text-2xl text-white">{stat.dirtyRangeBytes}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">批次数</p><div className="mt-2 font-display text-2xl text-white">{stat.batchCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="metric-label">状态切换</p><div className="mt-2 font-display text-2xl text-white">{stat.stateChanges}</div></div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-sm text-slate-300">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">材质桶</p><div className="mt-1 text-lg text-white">{stat.materialBucketCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">几何桶</p><div className="mt-1 text-lg text-white">{stat.geometryBucketCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">环形深度</p><div className="mt-1 text-lg text-white">{stat.ringBufferDepth}</div></div>
          </div>
        </section>

        <section className="space-y-3 rounded-[24px] border border-white/10 bg-black/20 p-5">
          <div className="flex items-center justify-between">
            <p className="panel-heading">Profiler 细项</p>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-400">内部指标</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">脏区数量</p><div className="mt-1 text-lg text-white">{stat.dirtyRangeCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">完整上传</p><div className="mt-1 text-lg text-white">{stat.fullUploadCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">局部上传</p><div className="mt-1 text-lg text-white">{stat.partialUploadCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">FrameGraph Pass</p><div className="mt-1 text-lg text-white">{stat.frameGraphPassCount}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">Pipeline Cache</p><div className="mt-1 text-lg text-white">{stat.pipelineCacheSize}</div></div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"><p className="metric-label">BindGroup Cache</p><div className="mt-1 text-lg text-white">{stat.bindGroupCacheSize}</div></div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="metric-label">已展示资产</p>
            <div className="mt-2 font-display text-2xl text-white">{visibleAssets.length}</div>
            <p className="mt-2 text-sm text-slate-400">当前模式下已挂载资产 {stat.loadedAssetCount} 项。</p>
          </div>
        </section>
      </div>
    </section>
  );
}
