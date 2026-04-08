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
    <div className="min-h-screen bg-transparent text-slate-100">
      <Header />
      <main className="mx-auto flex max-w-[1880px] flex-col gap-4 px-4 py-4 md:px-6">
        <section
          className={
            sidebarCollapsed
              ? "grid min-h-[calc(100vh-140px)] grid-cols-1 gap-4 transition-[grid-template-columns] duration-300 xl:grid-cols-[84px_minmax(0,1fr)]"
              : "grid min-h-[calc(100vh-140px)] grid-cols-1 gap-4 transition-[grid-template-columns] duration-300 xl:grid-cols-[290px_minmax(0,1fr)]"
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
  );
}
