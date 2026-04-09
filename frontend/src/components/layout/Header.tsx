import { NavLink } from "react-router-dom";

import { BACKEND_BASE_URL } from "../../app/config";
import { useAppStore } from "../../store/useAppStore";


const navItems = [
  { to: "/compare", label: "对比模式" },
  { to: "/webgpu", label: "WebGPU" },
  { to: "/webgl", label: "WebGL" },
  { to: "/admin-link", label: "后台入口" },
];

const modeLabels = {
  compare: "对比模式",
  webgpu: "WebGPU 模式",
  webgl: "WebGL 模式",
};


export function Header() {
  const assets = useAppStore((state) => state.assets);
  const scenes = useAppStore((state) => state.scenes);
  const activeMode = useAppStore((state) => state.activeMode);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/55 backdrop-blur-3xl">
      <div className="mx-auto max-w-[1880px] px-4 py-4 md:px-6">
        <div className="panel-surface relative overflow-hidden px-5 py-5 md:px-6">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" />
            <div className="absolute -left-16 top-0 h-36 w-36 rounded-full bg-lab-400/[0.12] blur-3xl" />
            <div className="absolute right-0 top-6 h-28 w-28 rounded-full bg-cyan-200/10 blur-3xl" />
          </div>

          <div className="relative flex flex-col gap-5">
            <div className="soft-divider flex flex-col gap-4 pb-5 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div className="grid h-[56px] w-[56px] place-items-center rounded-[24px] border border-lab-300/25 bg-gradient-to-br from-lab-400 via-lab-300 to-cyan-100 font-display text-sm tracking-[0.24em] text-lab-950 shadow-[0_20px_50px_-24px_rgba(76,229,214,0.95)]">
                  WG
                </div>
                <div className="min-w-0">
                  <p className="panel-heading">地理空间渲染实验平台</p>
                  <h1 className="truncate font-display text-[clamp(1.55rem,2vw,2.15rem)] text-white">WebGPU 地理场景优化器</h1>
                  <p className="mt-1 text-sm text-slate-400">统一控制场景、规则过滤、渲染对比与运行时观测。</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                <div className="rounded-full border border-lab-400/20 bg-lab-400/10 px-4 py-2 text-sm text-lab-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                  当前模式：{modeLabels[activeMode]}
                </div>
                <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                  {assets.length} 个模型 / {scenes.length} 个场景
                </div>
                <a
                  className="chrome-button"
                  href={`${BACKEND_BASE_URL}/admin/assets`}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开后台
                </a>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-2 overflow-x-auto app-scrollbar">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-pill whitespace-nowrap ${
                      isActive
                        ? "border-lab-400/60 bg-lab-400/15 text-white shadow-[0_12px_24px_-18px_rgba(76,229,214,0.95)]"
                        : "border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-white"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
