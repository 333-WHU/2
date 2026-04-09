import { useEffect, useMemo, useRef, useState } from "react";

import type { AssetType, Mode } from "../../app/types";
import { selectGroupedAssets, useAppStore } from "../../store/useAppStore";


const sectionLinks = [
  { id: "scene-binding", label: "场景" },
  { id: "asset-items", label: "资源" },
];

const assetTypeLabels: Record<AssetType, string> = {
  terrain: "地形",
  imagery: "影像",
  "3dtiles": "3D Tiles",
  model: "模型",
};

function RailMetric({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/[0.05] px-3 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <div className="font-display text-xl text-white">{value}</div>
      <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-400">{label}</div>
    </div>
  );
}

function SceneDropdown({
  value,
  options,
  disabled,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-11 w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-left text-sm text-white outline-none transition hover:border-lab-400/40 hover:bg-white/[0.06] focus:border-lab-400/50 focus:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="truncate">{selected?.label ?? "请选择场景"}</span>
        <span className={`ml-3 text-xs text-slate-400 transition ${open ? "rotate-180" : ""}`}>▼</span>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30 overflow-hidden rounded-[22px] border border-white/10 bg-slate-950/95 p-2 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div role="listbox" className="max-h-64 space-y-1 overflow-y-auto app-scrollbar">
            {options.map((option) => {
              const selectedOption = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={selectedOption}
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left text-sm transition ${
                    selectedOption
                      ? "bg-lab-400/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                      : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                  }`}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <span className="truncate">{option.label}</span>
                  {selectedOption ? <span className="ml-3 text-xs uppercase tracking-[0.16em] text-lab-300">当前</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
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
  const toggleAsset = useAppStore((state) => state.toggleAsset);
  const setSelectedScene = useAppStore((state) => state.setSelectedScene);
  const requestAssetFocus = useAppStore((state) => state.requestAssetFocus);
  const isBooting = useAppStore((state) => state.isBooting);
  const activeScene = useMemo(
    () => (selectedSceneId === null ? null : scenes.find((scene) => scene.id === selectedSceneId) ?? null),
    [scenes, selectedSceneId],
  );
  const controllableAssets = useMemo(() => {
    if (activeScene) {
      const sceneAssetIds = new Set(activeScene.asset_ids);
      return assets.filter((asset) => sceneAssetIds.has(asset.id));
    }

    return assets;
  }, [activeScene, assets]);
  const groupedAssets = useMemo(() => selectGroupedAssets(controllableAssets), [controllableAssets]);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const sceneOptions = useMemo(
    () => [
      { value: "manual", label: "手动选择" },
      ...scenes.map((scene) => ({
        value: String(scene.id),
        label: `${scene.name}${scene.is_default ? "（默认）" : ""}`,
      })),
    ],
    [scenes],
  );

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
      className={`panel-surface relative overflow-hidden p-4 transition-[width,padding,height] duration-300 xl:sticky xl:top-24 xl:max-h-[calc(100vh-124px)] ${
        collapsed ? "min-h-[220px] xl:px-3" : "min-h-[780px]"
      }`}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-white/[0.05] to-transparent" />
        <div className="absolute left-0 top-10 h-28 w-28 rounded-full bg-lab-400/10 blur-3xl" />
      </div>

      <div className={`relative flex h-full flex-col gap-4 xl:grid xl:items-start ${collapsed ? "xl:grid-cols-1" : "xl:grid-cols-[96px_minmax(0,1fr)]"}`}>
        <div className={`flex gap-2 overflow-x-auto pb-1 app-scrollbar xl:sticky xl:top-0 xl:overflow-visible ${collapsed ? "xl:flex-col xl:pr-0" : "xl:flex-col xl:pr-4"}`}>
          <div className="rounded-[26px] border border-white/10 bg-gradient-to-b from-white/[0.08] to-black/25 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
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
              <RailMetric value={selectedAssetIds.length} label={collapsed ? "选" : "已显"} />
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
          className={`flex min-h-0 flex-col gap-5 overflow-hidden transition-[max-height,opacity] duration-200 ${
            collapsed ? "max-h-0 opacity-0 xl:pr-0" : "opacity-100 xl:max-h-[calc(100vh-132px)] xl:overflow-y-auto xl:pr-1 app-scrollbar"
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
              <SceneDropdown
                value={selectedSceneId === null ? "manual" : String(selectedSceneId)}
                options={sceneOptions}
                disabled={isBooting}
                onChange={(nextValue) => {
                  void setSelectedScene(nextValue === "manual" ? null : Number(nextValue));
                }}
              />
            </label>

            <p className="text-xs leading-6 text-slate-400">
              选择场景后，前端会向后端请求该场景绑定的启用模型集合，保证展示结果与后台配置一致。
            </p>
          </section>

          <section id="asset-items" className="space-y-4">
            <div className="soft-divider sticky top-0 z-10 flex items-end justify-between bg-[linear-gradient(180deg,rgba(4,11,21,0.95),rgba(4,11,21,0.72)_70%,transparent)] pb-3">
              <div>
                <p className="panel-heading">资源显隐</p>
                <h3 className="section-title">逐项控制</h3>
              </div>
              <span className="text-xs uppercase tracking-[0.16em] text-slate-400">
                {controllableAssets.filter((asset) => selectedAssetIds.includes(asset.id)).length}/{controllableAssets.length} 已显
              </span>
            </div>

            <div className="max-h-[520px] space-y-4 overflow-y-auto pr-1 app-scrollbar">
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
                      const canFly = true;

                      return (
                        <label
                          key={asset.id}
                          className={`panel-card block px-4 py-4 transition ${
                            checked
                              ? "border-lab-400/40 bg-[linear-gradient(180deg,rgba(54,184,255,0.14),rgba(54,184,255,0.05))] shadow-[0_20px_40px_-28px_rgba(54,184,255,0.7)]"
                              : "hover:bg-white/[0.05]"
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
                                  {assetTypeLabels[asset.type]}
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

              {!controllableAssets.length && (
                <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-slate-400">
                  {activeScene ? "当前场景没有可控制的模型。" : "正在等待后端返回模型清单..."}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </aside>
  );
}
