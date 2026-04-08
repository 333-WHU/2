import { useMemo, useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import type { AssetType, BufferStrategy, ImportanceLevel, Mode } from "../../app/types";
import { selectGroupedAssets, selectVisibleAssets, useAppStore } from "../../store/useAppStore";


const sectionLinks = [
  { id: "scene-binding", label: "场景" },
  { id: "rule-filter", label: "规则" },
  { id: "buffer-strategy", label: "缓冲" },
  { id: "asset-types", label: "分类" },
  { id: "asset-items", label: "资产" },
];

const assetTypeLabels: Record<AssetType, string> = {
  terrain: "地形",
  imagery: "影像",
  "3dtiles": "3D Tiles",
  model: "模型",
};

const bufferStrategyLabels: Record<BufferStrategy, string> = {
  "queue-write": "queue.writeBuffer",
  "staging-copy": "暂存后拷贝",
  "double-buffer": "双缓冲",
  "triple-buffer": "三缓冲",
  "ring-buffer": "环形缓冲",
};

const importanceOptions: Array<ImportanceLevel | "all"> = ["all", "medium", "high", "critical"];

export function LeftControlPanel({
  mode,
  collapsed,
  onToggleCollapse,
}: {
  mode: Mode;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const assets = useAppStore((state) => state.assets);
  const scenes = useAppStore((state) => state.scenes);
  const selectedSceneId = useAppStore((state) => state.selectedSceneId);
  const selectedAssetIds = useAppStore((state) => state.selectedAssetIds);
  const assetTypeVisibility = useAppStore((state) => state.assetTypeVisibility);
  const minImportanceFilter = useAppStore((state) => state.minImportanceFilter);
  const bufferStrategy = useAppStore((state) => state.bufferStrategy);
  const toggleAsset = useAppStore((state) => state.toggleAsset);
  const toggleAssetType = useAppStore((state) => state.toggleAssetType);
  const setImportanceFilter = useAppStore((state) => state.setImportanceFilter);
  const setBufferStrategy = useAppStore((state) => state.setBufferStrategy);
  const setSelectedScene = useAppStore((state) => state.setSelectedScene);
  const requestAssetFocus = useAppStore((state) => state.requestAssetFocus);
  const isBooting = useAppStore((state) => state.isBooting);
  const visibleAssets = useAppStore(useShallow(selectVisibleAssets));
  const groupedAssets = useMemo(() => selectGroupedAssets(assets), [assets]);
  const webGpuRelevant = mode !== "webgl";
  const contentRef = useRef<HTMLDivElement | null>(null);

  const scrollToSection = (sectionId: string) => {
    const container = contentRef.current;
    if (!container) {
      return;
    }

    const target = container.querySelector<HTMLElement>(`#${sectionId}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <aside
      className={`panel-surface p-4 transition-[width,padding,height] duration-300 xl:sticky xl:top-4 xl:max-h-[calc(100vh-32px)] ${
        collapsed ? "min-h-[132px] xl:px-3" : "min-h-[720px]"
      }`}
    >
      <div className={`flex h-full flex-col gap-4 xl:grid xl:items-start ${collapsed ? "xl:grid-cols-1" : "xl:grid-cols-[88px_minmax(0,1fr)]"}`}>
        <div className={`flex gap-2 overflow-x-auto pb-1 xl:sticky xl:top-0 xl:overflow-visible ${collapsed ? "xl:flex-col xl:pr-0" : "xl:flex-col xl:pr-2"}`}>
          <div className="rounded-[22px] border border-white/10 bg-black/20 p-3">
            <div className={`flex ${collapsed ? "justify-center" : "items-start justify-between gap-3"}`}>
              {collapsed ? null : <p className="panel-heading">侧栏</p>}
              <button
                type="button"
                aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
                aria-expanded={!collapsed}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lg text-slate-200 transition hover:border-lab-400/50 hover:bg-lab-400/10 hover:text-white ${
                  collapsed ? "mx-auto" : "shrink-0"
                }`}
                onClick={onToggleCollapse}
              >
                {collapsed ? ">" : "<"}
              </button>
            </div>

            <div className="mt-3 grid gap-2 text-center">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-2 py-3">
                <div className="font-display text-xl text-white">{scenes.length}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-400">{collapsed ? "景" : "场景"}</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-2 py-3">
                <div className="font-display text-xl text-white">{visibleAssets.length}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-400">{collapsed ? "挂" : "挂载"}</div>
              </div>
            </div>
          </div>

          {sectionLinks.map((section) => (
            <button
              key={section.id}
              type="button"
              title={collapsed ? section.label : undefined}
              aria-label={section.label}
              className={`inline-flex min-w-[72px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:border-lab-400/50 hover:bg-lab-400/10 hover:text-white xl:min-h-[56px] xl:w-full ${
                collapsed ? "xl:min-w-0 xl:px-0" : ""
              }`}
              onClick={() => scrollToSection(section.id)}
            >
              {collapsed ? section.label.slice(0, 1) : section.label}
            </button>
          ))}
        </div>

        <div
          ref={contentRef}
          className={`flex min-h-0 flex-col gap-5 overflow-hidden transition-[max-height,opacity] duration-200 xl:pr-1 ${
            collapsed ? "max-h-0 opacity-0 xl:pr-0" : "opacity-100 xl:max-h-[calc(100vh-64px)] xl:overflow-y-auto"
          }`}
          aria-hidden={collapsed}
        >
          <section id="scene-binding" className="space-y-4 rounded-[24px] border border-white/10 bg-black/20 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="panel-heading">默认显示集</p>
                <h3 className="section-title">场景绑定</h3>
              </div>
              <span className="text-xs uppercase tracking-[0.16em] text-slate-400">{scenes.length} 个场景</span>
            </div>

            <label className="field">
              <span>当前场景</span>
              <select
                value={selectedSceneId ?? "manual"}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  void setSelectedScene(nextValue === "manual" ? null : Number(nextValue));
                }}
              >
                <option value="manual">手动选择</option>
                {scenes.map((scene) => (
                  <option key={scene.id} value={scene.id}>
                    {scene.name}{scene.is_default ? "（默认）" : ""}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-xs leading-6 text-slate-400">
              选择场景后，前端会向后端请求该场景绑定的启用资产集合，保证展示结果与后台配置一致。
            </p>
          </section>

          <section id="rule-filter" className="space-y-4 rounded-[24px] border border-white/10 bg-black/20 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="panel-heading">业务规则</p>
                <h3 className="section-title">GPU 筛选链路</h3>
              </div>
              <span className="text-xs uppercase tracking-[0.16em] text-slate-400">运行中</span>
            </div>

            <label className="field">
              <span>最低重要性</span>
              <select value={minImportanceFilter} onChange={(event) => setImportanceFilter(event.target.value as ImportanceLevel | "all")}>
                {importanceOptions.map((option) => (
                  <option key={option} value={option}>
                    {option === "all" ? "全部优先级" : `${option.toUpperCase()} 及以上`}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-xs leading-6 text-slate-400">
              类型可见性和重要性阈值会统一折叠到同一套规则掩码中，Compare、WebGPU、WebGL 三种模式共享相同筛选策略。
            </p>
          </section>

          <section id="buffer-strategy" className="space-y-4 rounded-[24px] border border-white/10 bg-black/20 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="panel-heading">动态缓冲策略</p>
                <h3 className="section-title">写入策略</h3>
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-lab-300">
                {bufferStrategyLabels[bufferStrategy]}
              </span>
            </div>

            <div className="grid gap-2">
              {(Object.keys(bufferStrategyLabels) as BufferStrategy[]).map((strategy) => (
                <button
                  key={strategy}
                  type="button"
                  disabled={!webGpuRelevant}
                  className={`rounded-2xl border px-4 py-3 text-left transition ${
                    bufferStrategy === strategy
                      ? "border-lab-400/40 bg-lab-400/10 text-white"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.05]"
                  } ${webGpuRelevant ? "" : "cursor-not-allowed opacity-45"}`}
                  onClick={() => setBufferStrategy(strategy)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{bufferStrategyLabels[strategy]}</span>
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400">{strategy}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section id="asset-types" className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="panel-heading">类型开关</p>
                <h3 className="section-title">资源分类</h3>
              </div>
              <span className="text-xs uppercase tracking-[0.16em] text-slate-400">可见 {visibleAssets.length}</span>
            </div>

            <div className="grid gap-3">
              {(Object.keys(assetTypeLabels) as AssetType[]).map((assetType) => {
                const isEnabled = assetTypeVisibility[assetType];
                const count = groupedAssets[assetType].length;
                return (
                  <button
                    key={assetType}
                    type="button"
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                      isEnabled ? "border-lab-400/40 bg-lab-400/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.05]"
                    }`}
                    onClick={() => toggleAssetType(assetType)}
                  >
                    <div>
                      <p className="font-medium text-white">{assetTypeLabels[assetType]}</p>
                      <p className="mt-1 text-sm text-slate-400">已注册 {count} 项</p>
                    </div>
                    <span className="rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300">
                      {isEnabled ? "开" : "关"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section id="asset-items" className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="panel-heading">资产显隐</p>
                <h3 className="section-title">逐项控制</h3>
              </div>
              <span className="text-xs uppercase tracking-[0.16em] text-slate-400">{selectedAssetIds.length}/{assets.length} 已选</span>
            </div>

            <div className="max-h-[520px] space-y-4 overflow-y-auto pr-1">
              {(Object.keys(assetTypeLabels) as AssetType[]).map((assetType) => {
                const bucket = groupedAssets[assetType];
                if (!bucket.length) {
                  return null;
                }

                return (
                  <div key={assetType} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <p className="text-xs uppercase tracking-[0.18em] text-slate-400">{assetTypeLabels[assetType]}</p>
                      <span className="text-xs text-slate-500">
                        {bucket.filter((asset) => selectedAssetIds.includes(asset.id)).length}/{bucket.length}
                      </span>
                    </div>

                    {bucket.map((asset) => {
                      const checked = selectedAssetIds.includes(asset.id);
                      const categoryEnabled = assetTypeVisibility[asset.type];
                      const canFly = asset.type === "model" || asset.type === "3dtiles";
                      const effectiveVisible = checked && categoryEnabled;

                      return (
                        <label
                          key={asset.id}
                          className={`block rounded-2xl border px-4 py-3 transition ${
                            effectiveVisible ? "border-lab-400/40 bg-lab-400/10" : "border-white/10 bg-white/[0.03]"
                          } ${asset.enabled ? "cursor-pointer" : "opacity-50"}`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              className="mt-1 h-4 w-4 rounded border-white/20 bg-transparent accent-cyan-400"
                              type="checkbox"
                              checked={checked}
                              disabled={!asset.enabled || isBooting}
                              onChange={() => toggleAsset(asset.id)}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="block truncate font-medium text-white">{asset.name}</span>
                                  <p className="mt-1 max-h-12 overflow-hidden text-sm leading-6 text-slate-400">
                                    {asset.description || asset.file_path}
                                  </p>
                                </div>
                                <span className="rounded-full border border-white/10 px-2 py-1 font-mono text-[11px] uppercase text-slate-300">
                                  {asset.importance_level}
                                </span>
                              </div>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-2 py-1 font-mono text-[11px] uppercase tracking-[0.16em] ${
                                    categoryEnabled
                                      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
                                      : "border-white/10 bg-white/[0.04] text-slate-400"
                                  }`}
                                >
                                  {categoryEnabled ? "分类开启" : "分类关闭"}
                                </span>
                                {canFly ? (
                                  <button
                                    type="button"
                                    className="chrome-button"
                                    onClick={(event) => {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      requestAssetFocus(asset.id);
                                    }}
                                  >
                                    定位
                                  </button>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                );
              })}

              {!assets.length && (
                <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-slate-400">
                  正在等待后端返回资产清单...
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}
