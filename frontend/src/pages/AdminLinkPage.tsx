import { useEffect } from "react";

import { BACKEND_BASE_URL } from "../app/config";
import { Header } from "../components/layout/Header";
import { useAppStore } from "../store/useAppStore";


export function AdminLinkPage() {
  const assets = useAppStore((state) => state.assets);
  const scenes = useAppStore((state) => state.scenes);
  const fetchBootstrapData = useAppStore((state) => state.fetchBootstrapData);

  useEffect(() => {
    void fetchBootstrapData();
  }, [fetchBootstrapData]);

  return (
    <div className="min-h-screen bg-transparent text-slate-100">
      <Header />
      <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-6">
        <section className="panel-surface overflow-hidden p-8">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-5">
              <div>
                <p className="panel-heading">Control Plane Bridge</p>
                <h2 className="mt-2 font-display text-4xl text-white">Backend Management Access</h2>
              </div>
              <p className="max-w-2xl text-sm leading-7 text-slate-300">
                Use the admin control plane to manage assets, upload files, and compose scenes. The
                frontend shell reads from the same API, so registry changes appear in the workbench
                without changing the UI code path.
              </p>

              <div className="flex flex-wrap gap-3">
                <a
                  className="chrome-button"
                  href={`${BACKEND_BASE_URL}/admin/assets`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Asset Admin
                </a>
                <a
                  className="chrome-button"
                  href={`${BACKEND_BASE_URL}/admin/scenes`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Scene Admin
                </a>
                <a
                  className="chrome-button"
                  href={`${BACKEND_BASE_URL}/docs`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open API Docs
                </a>
              </div>
            </div>

            <div className="grid gap-4">
              <div className="rounded-[28px] border border-white/10 bg-white/[0.03] p-6">
                <p className="metric-label">Backend Endpoints</p>
                <div className="mt-4 space-y-3 font-mono text-sm text-lab-300">
                  <div>{BACKEND_BASE_URL}/api/assets</div>
                  <div>{BACKEND_BASE_URL}/api/scenes</div>
                  <div>{BACKEND_BASE_URL}/api/uploads</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-[24px] border border-white/10 bg-black/20 p-5">
                  <p className="metric-label">Assets Loaded</p>
                  <div className="mt-2 font-display text-4xl text-white">{assets.length}</div>
                </div>
                <div className="rounded-[24px] border border-white/10 bg-black/20 p-5">
                  <p className="metric-label">Scenes Loaded</p>
                  <div className="mt-2 font-display text-4xl text-white">{scenes.length}</div>
                </div>
              </div>

              <div className="rounded-[28px] border border-dashed border-white/10 px-6 py-5 text-sm leading-7 text-slate-400">
                The admin pages are intentionally lightweight and use Jinja2 templates so the
                control plane remains independent from the React shell.
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
