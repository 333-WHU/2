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
    <header className="border-b border-white/10 bg-black/20 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1880px] items-center justify-between gap-6 px-5 py-4 md:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-lab-500 to-lab-300 font-display text-sm tracking-[0.24em] text-lab-950">
            WG
          </div>
          <div className="min-w-0">
            <p className="panel-heading">地理空间渲染实验平台</p>
            <h1 className="truncate font-display text-2xl text-white">WebGPU 地理场景优化器</h1>
          </div>
        </div>

        <nav className="hidden items-center gap-2 lg:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `nav-pill ${
                  isActive
                    ? "border-lab-400/60 bg-lab-400/15 text-white"
                    : "border-white/10 bg-white/[0.04] text-slate-300"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 xl:flex">
          <div className="rounded-full border border-lab-400/20 bg-lab-400/10 px-4 py-2 text-sm text-lab-300">
            当前模式：{modeLabels[activeMode]}
          </div>
          <div className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-300">
            {assets.length} 个资产 / {scenes.length} 个场景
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
    </header>
  );
}
