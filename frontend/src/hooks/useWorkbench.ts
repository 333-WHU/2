import { startTransition, useEffect } from "react";

import type { Mode } from "../app/types";
import { useAppStore } from "../store/useAppStore";


export function useWorkbench(mode: Mode) {
  const fetchBootstrapData = useAppStore((state) => state.fetchBootstrapData);
  const setMode = useAppStore((state) => state.setMode);
  const appendLog = useAppStore((state) => state.appendLog);
  const refreshStats = useAppStore((state) => state.refreshStats);

  useEffect(() => {
    void fetchBootstrapData();
  }, [fetchBootstrapData]);

  useEffect(() => {
    startTransition(() => {
      setMode(mode);
      appendLog(`Workspace switched to ${mode.toUpperCase()} mode.`, "info");
      refreshStats();
    });

    const timer = window.setInterval(() => {
      refreshStats();
    }, 2200);

    return () => {
      window.clearInterval(timer);
    };
  }, [appendLog, mode, refreshStats, setMode]);
}
