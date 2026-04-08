import { useDeferredValue, useMemo } from "react";

import type { LogFilter } from "../../app/types";
import { useAppStore } from "../../store/useAppStore";


const levelStyles = {
  info: "border-cyan-400/20 bg-cyan-400/10 text-cyan-100",
  success: "border-emerald-400/20 bg-emerald-400/10 text-emerald-100",
  warning: "border-amber-400/20 bg-amber-400/10 text-amber-100",
  error: "border-rose-400/20 bg-rose-400/10 text-rose-100",
};

const filterOptions: LogFilter[] = ["all", "info", "success", "warning", "error"];
const filterLabels: Record<LogFilter, string> = {
  all: "全部",
  info: "信息",
  success: "成功",
  warning: "警告",
  error: "错误",
};

export function LogPanel() {
  const logs = useAppStore((state) => state.logs);
  const logFilter = useAppStore((state) => state.logFilter);
  const logSearchText = useAppStore((state) => state.logSearchText);
  const setLogFilter = useAppStore((state) => state.setLogFilter);
  const setLogSearchText = useAppStore((state) => state.setLogSearchText);
  const filteredLogs = useMemo(() => {
    const keyword = logSearchText.trim().toLowerCase();

    return logs.filter((log) => {
      const matchesLevel = logFilter === "all" || log.level === logFilter;
      const matchesKeyword = keyword.length === 0 || log.message.toLowerCase().includes(keyword);
      return matchesLevel && matchesKeyword;
    });
  }, [logFilter, logSearchText, logs]);
  const deferredLogs = useDeferredValue(filteredLogs);
  const totalLogs = logs.length;

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="panel-heading">系统日志</p>
            <h3 className="section-title">运行事件</h3>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              可按级别与关键词过滤前端和运行时消息，用于定位后端握手、渲染回退、规则切换与同步事件。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filterOptions.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`rounded-full border px-3 py-2 font-mono text-xs uppercase tracking-[0.16em] ${
                  logFilter === filter
                    ? "border-lab-400/40 bg-lab-400/10 text-lab-200"
                    : "border-white/10 bg-white/[0.04] text-slate-300"
                }`}
                onClick={() => setLogFilter(filter)}
              >
                {filterLabels[filter]}
              </button>
            ))}
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-xs uppercase tracking-[0.16em] text-slate-300">
              {deferredLogs.length}/{totalLogs} 条
            </span>
          </div>
        </div>

        <label className="field max-w-xl">
          <span className="text-xs uppercase tracking-[0.18em] text-slate-400">关键词过滤</span>
          <input
            type="text"
            value={logSearchText}
            placeholder="按日志内容搜索"
            onChange={(event) => setLogSearchText(event.target.value)}
          />
        </label>
      </div>

      <div className="grid gap-3 p-5 md:grid-cols-2 2xl:grid-cols-4">
        {deferredLogs.map((log) => (
          <article key={log.id} className={`rounded-2xl border p-4 ${levelStyles[log.level]}`}>
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-xs uppercase tracking-[0.18em]">{filterLabels[log.level]}</span>
              <span className="font-mono text-xs text-white/70">{log.timestamp}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-white/90">{log.message}</p>
          </article>
        ))}
        {deferredLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-slate-400">
            当前筛选条件下没有匹配日志。
          </div>
        ) : null}
      </div>
    </section>
  );
}
