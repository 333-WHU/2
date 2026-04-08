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
        <div className="absolute left-[6%] top-28 h-56 w-56 rounded-full bg-lab-400/10 blur-3xl" />
        <div className="absolute right-[8%] top-[18rem] h-64 w-64 rounded-full bg-cyan-200/8 blur-3xl" />
      </div>

      <div className="relative z-10">
        <Header />
        <main className="mx-auto flex max-w-[1880px] flex-col gap-5 px-4 py-5 md:px-6 md:py-6">
          <section
            className={
              sidebarCollapsed
                ? "grid min-h-[calc(100vh-152px)] grid-cols-1 gap-5 transition-[grid-template-columns] duration-300 xl:grid-cols-[92px_minmax(0,1fr)]"
                : "grid min-h-[calc(100vh-152px)] grid-cols-1 gap-5 transition-[grid-template-columns] duration-300 xl:grid-cols-[320px_minmax(0,1fr)]"
            }
          >
            <LeftControlPanel
              mode={mode}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
            />
            <SceneModeWorkspace mode={mode} />
          </section>

          {mode === "compare" ? null : <PerformancePanel />}
          <LogPanel />
        </main>
      </div>
    </div>
  );
}
