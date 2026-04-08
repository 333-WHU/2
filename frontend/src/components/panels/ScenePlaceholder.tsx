import type { Mode } from "../../app/types";
import { useAppStore } from "../../store/useAppStore";


const modeCopy: Record<Mode, { title: string; accent: string; note: string }> = {
  compare: {
    title: "Compare Workspace Placeholder",
    accent: "Dual renderer sync, delta overlays, and synchronized camera hooks land here next.",
    note: "Prepared for split-view benchmark orchestration.",
  },
  webgpu: {
    title: "WebGPU Renderer Placeholder",
    accent: "Reserved for compute-assisted culling, pipeline state tuning, and GPU timing probes.",
    note: "Prepared for modern GPU-native render integration.",
  },
  webgl: {
    title: "WebGL Baseline Placeholder",
    accent: "Reserved for legacy renderer baseline, draw-call tracking, and compatibility profiling.",
    note: "Prepared for baseline comparative instrumentation.",
  },
};


export function ScenePlaceholder({
  mode,
  selectedAssetIds,
}: {
  mode: Mode;
  selectedAssetIds: number[];
}) {
  const assets = useAppStore((state) => state.assets);
  const selectedAssets = assets.filter((asset) => selectedAssetIds.includes(asset.id));
  const copy = modeCopy[mode];

  return (
    <section className="panel-surface relative overflow-hidden p-5">
      <div className="absolute inset-0 bg-grid bg-[size:42px_42px] opacity-25" />
      <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-lab-400/10 to-transparent" />
      <div className="absolute left-8 top-8 h-28 w-28 rounded-full bg-lab-400/10 blur-3xl" />

      <div className="relative flex h-full min-h-[620px] flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="panel-heading">Scene Stage</p>
              <h3 className="font-display text-4xl text-white">{copy.title}</h3>
            </div>
            <div className="rounded-full border border-lab-400/25 bg-lab-400/10 px-4 py-2 font-mono text-sm text-lab-300">
              {selectedAssets.length} assets mounted
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="rounded-[28px] border border-white/10 bg-black/20 p-8">
              <div className="flex h-[360px] flex-col justify-between rounded-[24px] border border-dashed border-lab-300/30 bg-gradient-to-br from-lab-900/80 via-lab-850/80 to-black/20 p-8">
                <div className="space-y-3">
                  <span className="inline-flex rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs uppercase tracking-[0.2em] text-slate-300">
                    Scene Placeholder
                  </span>
                  <h4 className="max-w-2xl font-display text-3xl leading-tight text-white">
                    Central viewport reserved for future Cesium and renderer embedding.
                  </h4>
                  <p className="max-w-2xl text-sm leading-7 text-slate-300">{copy.accent}</p>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="metric-label">Viewport</p>
                    <div className="mt-2 text-lg text-white">16:9 Research Canvas</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="metric-label">Hook Slot</p>
                    <div className="mt-2 text-lg text-white">Renderer Adapter</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="metric-label">Extension</p>
                    <div className="mt-2 text-lg text-white">Telemetry Overlay</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[28px] border border-white/10 bg-white/[0.03] p-6">
                <p className="panel-heading">Pipeline Readiness</p>
                <h4 className="mt-3 font-display text-2xl text-white">{copy.note}</h4>
                <p className="mt-3 text-sm leading-7 text-slate-400">
                  This module currently focuses on layout, data flow, and system integration. The
                  real renderer will plug into the reserved core directories without changing page
                  structure.
                </p>
              </div>

              <div className="rounded-[28px] border border-white/10 bg-white/[0.03] p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="panel-heading">Mounted Assets</p>
                    <h4 className="mt-2 font-display text-2xl text-white">Selection Snapshot</h4>
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-slate-300">
                    Live
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  {selectedAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-medium text-white">{asset.name}</span>
                        <span className="font-mono text-xs uppercase text-lab-300">
                          {asset.type}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-400">{asset.file_path}</p>
                    </div>
                  ))}

                  {!selectedAssets.length && (
                    <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">
                      No asset layers selected. Enable one or more layers from the left control panel.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
            <p className="metric-label">Cesium Slot</p>
            <div className="mt-2 text-lg text-white">src/core/cesium</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
            <p className="metric-label">WebGPU Slot</p>
            <div className="mt-2 text-lg text-white">src/core/webgpu</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
            <p className="metric-label">WebGL Slot</p>
            <div className="mt-2 text-lg text-white">src/core/webgl</div>
          </div>
        </div>
      </div>
    </section>
  );
}
