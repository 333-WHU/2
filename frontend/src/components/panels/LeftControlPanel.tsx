import { useMemo, useRef } from "react";

import type { AssetType, ImportanceLevel, Mode } from "../../app/types";
import { selectGroupedAssets, useAppStore } from "../../store/useAppStore";


const sectionLinks = [
  { id: "scene-binding", label: "场景" },
  { id: "rule-filter", label: "规则" },
  { id: "asset-items", label: "模型" },
];

const assetTypeLabels: Record<AssetType, string> = {
  terrain: "地形",
  imagery: "影像",
  "3dtiles": "3D Tiles",
  model: "模型",
};

const importanceOptions: Array<ImportanceLevel | "all"> = ["all", "medium", "high", "critical"];

function RailMetric({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3 text-center">
      <div className="font-display text-xl text-white">{value}</div>
      <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-400">{label}</div>
    </div>
  );
}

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
  const minImportanceFilter = useAppStore((state) => state.minImportanceFilter);
  const toggleAsset = useAppStore((state) => state.toggleAsset);
  const setImportanceFilter = useAppStore((state) => state.setImportanceFilter);
  const setSelectedScene = useAppStore((state) => state.setSelectedScene);
  const requestAssetFocus = useAppStore((state) => state.requestAssetFocus);
  const isBooting = useAppStore((state) => state.isBooting);
  const groupedAssets = useMemo(() => selectGroupedAssets(assets), [assets]);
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
      className={`panel-surface p-4 transition-[width,padding,height] duration-300 xl:sticky xl:top-24 xl:max-h-[calc(100vh-120px)] ${
        collapsed ? "min-h-[220px] xl:px-3" : "min-h-[780px]"
      }`}
    >
      <div className={`flex h-full flex-col gap-4 xl:grid xl:items-start ${collapsed ? "xl:grid-cols-1" : "xl:grid-cols-[92px_minmax(0,1fr)]"}`}>
        <div className={`flex gap-2 overflow-x-auto pb-1 xl:sticky xl:top-0 xl:overflow-visible ${collapsed ? "xl:flex-col xl:pr-0" : "xl:flex-col xl:pr-3"}`}>
          <div className="rounded-[24px] border border-white/10 bg-gradient-to-b from-white/[0.08] to-black/20 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className={`flex ${collapsed ? "justify-center" : "items-start justify-between gap-3"}`}>
              {collapsed ? null : (
                <div>
                  <p className="panel-heading">控制台</p>
                  <p className="mt-2 text-xs leading-5 text-slate-400">场景、规则与模型切换</p>
                </div>
              )}
              <button
                type="button"
                aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
                aria-expanded={!collapsed}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-lg text-slate-200 transition hover:border-lab-400/50 hover:bg-lab-400/10 hover:text-white ${
                  collapsed ? "mx-auto" : "shrink-0"
                }`}
                onClick={onToggleCollapse}
              >
                {collapsed ? ">" : "<"}
              </button>
            </div>

            <div className="mt-3 grid gap-2">
              <RailMetric value={scenes.length} label={collapsed ? "景" : "场景"} />
              <RailMetric value={selectedAssetIds.length} label={collapsed ? "选" : "已选"} />
            </div>
          </div>

          {sectionLinks.map((section) => (
            <button
              key={section.id}
              type="button"
              title={collapsed ? section.label : undefined}
              aria-label={section.label}
              className={`inline-flex min-w-[72px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300 transition hover:border-lab-400/50 hover:bg-lab-400/10 hover:text-white xl:min-h-[56px] xl:w-full ${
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
            collapsed ? "max-h-0 opacity-0 xl:pr-0" : "opacity-100 xl:max-h-[calc(100vh-132px)] xl:overflow-y-auto"
          }`}
          aria-hidden={collapsed}
        >
          <section id="scene-binding" className="panel-card space-y-4 p-5">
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
              选择场景后，前端会向后端请求该场景绑定的启用模型集合，保证展示结果与后台配置一致。
            </p>
          </section>

          <section id="rule-filter" className="panel-card space-y-4 p-5">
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
              当前界面保留重要性阈值作为唯一规则入口，资源分类开关已收起，避免侧栏过度分散。
            </p>
          </section>

          <section id="asset-items" className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="panel-heading">模型显隐</p>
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
                      const canFly = asset.type === "model" || asset.type === "3dtiles";

                      return (
                        <label
                          key={asset.id}
                          className={`panel-card block px-4 py-4 transition ${
                            checked ? "border-lab-400/40 bg-lab-400/10" : "hover:bg-white/[0.05]"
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
                  正在等待后端返回模型清单...
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}
