import { useDeferredValue, useMemo } from "react";

import type { LogFilter } from "../../app/types";
import { useAppStore } from "../../store/useAppStore";


const levelStyles = {
  info: "border-cyan-400/20 bg-cyan-400/[0.08] text-cyan-100",
  success: "border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-100",
  warning: "border-amber-400/20 bg-amber-400/[0.08] text-amber-100",
  error: "border-rose-400/20 bg-rose-400/[0.08] text-rose-100",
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
    <section className="panel-surface relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.05] to-transparent" />
        <div className="absolute right-12 top-10 h-24 w-24 rounded-full bg-lab-400/10 blur-3xl" />
      </div>

      <div className="relative flex flex-col gap-4 border-b border-white/10 px-5 py-5 md:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="panel-heading">系统日志</p>
            <h3 className="mt-2 font-display text-3xl text-white">运行事件</h3>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              统一查看握手、规则切换、渲染回退与同步消息，适合快速定位当前模式中的行为变化。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filterOptions.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`rounded-full border px-3 py-2 font-mono text-xs uppercase tracking-[0.16em] transition ${
                  logFilter === filter
                    ? "border-lab-400/40 bg-lab-400/10 text-lab-200"
                    : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]"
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
          <span>关键词过滤</span>
          <input
            type="text"
            value={logSearchText}
            placeholder="按日志内容搜索"
            onChange={(event) => setLogSearchText(event.target.value)}
          />
        </label>
      </div>

      <div className="relative p-5 md:p-6">
        <div className="overflow-hidden rounded-[28px] border border-white/10 bg-black/20 shadow-[0_26px_70px_-48px_rgba(0,0,0,0.95)]">
          {deferredLogs.length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-400">当前筛选条件下没有匹配日志。</div>
          ) : (
            deferredLogs.map((log, index) => (
              <article
                key={log.id}
                className={`grid gap-3 px-5 py-4 transition hover:bg-white/[0.03] md:grid-cols-[110px_1fr_120px] md:items-start ${
                  index === 0 ? "" : "border-t border-white/10"
                }`}
              >
                <div>
                  <span className={`inline-flex rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-[0.16em] ${levelStyles[log.level]}`}>
                    {filterLabels[log.level]}
                  </span>
                </div>
                <p className="text-sm leading-6 text-slate-200">{log.message}</p>
                <div className="font-mono text-xs text-slate-500 md:text-right">{log.timestamp}</div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
