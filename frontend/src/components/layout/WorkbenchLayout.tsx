import { useState } from "react";

import type { Mode } from "../../app/types";
import { useWorkbench } from "../../hooks/useWorkbench";
import { LeftControlPanel } from "../panels/LeftControlPanel";
import { LogPanel } from "../panels/LogPanel";
import { PerformancePanel } from "../panels/PerformancePanel";
import { SceneModeWorkspace } from "../panels/SceneModeWorkspace";
import { Header } from "./Header";


interface WorkbenchLayoutProps {
  mode: Mode;
  title: string;
  subtitle: string;
}


export function WorkbenchLayout({ mode }: WorkbenchLayoutProps) {
  useWorkbench(mode);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className="relative min-h-screen bg-transparent text-slate-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(circle_at_top,rgba(103,219,255,0.14),transparent_56%)]" />
        <div className="absolute left-[4%] top-28 h-64 w-64 rounded-full bg-lab-400/[0.12] blur-3xl" />
        <div className="absolute right-[7%] top-[18rem] h-72 w-72 rounded-full bg-cyan-200/10 blur-3xl" />
        <div className="absolute inset-x-[6%] top-[5.5rem] h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(103,219,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(103,219,255,0.03)_1px,transparent_1px)] bg-[length:72px_72px] opacity-40" />
      </div>

      <div className="relative z-10">
        <Header />
        <main className="mx-auto flex max-w-[1880px] flex-col gap-6 px-4 py-5 md:px-6 md:py-7">
          <section
            className={
              sidebarCollapsed
                ? "grid min-h-[calc(100vh-152px)] grid-cols-1 items-start gap-6 transition-[grid-template-columns] duration-300 xl:grid-cols-[96px_minmax(0,1fr)]"
                : "grid min-h-[calc(100vh-152px)] grid-cols-1 items-start gap-6 transition-[grid-template-columns] duration-300 xl:grid-cols-[340px_minmax(0,1fr)]"
            }
          >
            <LeftControlPanel
              mode={mode}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
            />
            <SceneModeWorkspace mode={mode} />
          </section>

          <section className="grid gap-6">
            {mode === "compare" ? null : <PerformancePanel />}
            <LogPanel />
          </section>
        </main>
      </div>
    </div>
  );
}
