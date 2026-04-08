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
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/55 backdrop-blur-2xl">
      <div className="mx-auto max-w-[1880px] px-5 py-4 md:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid h-[52px] w-[52px] place-items-center rounded-[22px] border border-lab-300/20 bg-gradient-to-br from-lab-400 via-lab-300 to-cyan-100 font-display text-sm tracking-[0.24em] text-lab-950 shadow-[0_18px_50px_-28px_rgba(76,229,214,0.8)]">
              WG
            </div>
            <div className="min-w-0">
              <p className="panel-heading">地理空间渲染实验平台</p>
              <h1 className="truncate font-display text-[clamp(1.45rem,2vw,2rem)] text-white">WebGPU 地理场景优化器</h1>
              <p className="mt-1 text-sm text-slate-400">统一控制场景、规则过滤、渲染对比与运行时观测。</p>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-4 xl:items-end">
            <nav className="hidden rounded-full border border-white/10 bg-white/[0.04] p-1 lg:flex lg:flex-wrap lg:items-center lg:gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-pill ${
                      isActive
                        ? "border-lab-400/60 bg-lab-400/15 text-white shadow-[0_10px_24px_-18px_rgba(76,229,214,0.9)]"
                        : "border-transparent bg-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04] hover:text-white"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex flex-wrap items-center gap-2 xl:justify-end">
              <div className="rounded-full border border-lab-400/20 bg-lab-400/10 px-4 py-2 text-sm text-lab-200">
                当前模式：{modeLabels[activeMode]}
              </div>
              <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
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
        </div>
      </div>
    </header>
  );
}
