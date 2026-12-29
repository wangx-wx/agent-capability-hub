import { useEffect, useState } from "react";
import { api, errorMessage, isAbortError } from "../lib/api";
import { Skeleton } from "./ui";

interface UsageStats {
  total: number;
  successful: number;
  failed: number;
}

/** Private cumulative usage summary card preserving data-testid assertions. */
export function UsageCard({ refreshToken }: { refreshToken: number }) {
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void api<UsageStats>("/api/usage", { signal: controller.signal })
      .then((result) => {
        setUsage(result);
        setError("");
      })
      .catch((reason) => {
        if (isAbortError(reason)) return;
        setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshToken]);

  return (
    <div className="rounded-[12px] border border-[var(--border-subtle)]/90 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--accent-soft)]/25 p-5 shadow-[var(--shadow-xs)] flex flex-col justify-between gap-4 transition-[border-color,box-shadow] duration-200 hover:border-[var(--border-strong)]/80">
      <div>
        <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">我的调用统计</h2>
        <p className="mt-1 text-[12px] text-[var(--text-secondary)] leading-relaxed">
          累计包含你全部 API Key 的正式调用。进行中与结果未知仅计入总次数，管理员试调用不计入。
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-sm)] border border-[var(--status-err-border)] bg-[var(--status-err-bg)] px-3 py-2 text-[12px] text-[var(--status-err)]"
        >
          {error}
        </div>
      )}

      {loading && !usage ? (
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="col-span-2 h-20 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className="grid grid-cols-2 rounded-[10px] border border-[var(--border-subtle)]/90 overflow-hidden bg-[var(--bg-surface)]">
          <div className="col-span-2 p-4 bg-[var(--bg-canvas)]/70 border-b border-[var(--border-subtle)]/80 flex flex-col gap-1 transition-colors duration-150 hover:bg-[var(--bg-subtle)]/55">
            <span className="text-[12px] text-[var(--text-secondary)]">总次数</span>
            <strong
              data-testid="usage-total"
              className="font-mono text-[28px] leading-tight font-semibold text-[var(--text-primary)] tabular-nums"
            >
              {usage?.total ?? "—"}
            </strong>
          </div>
          <div className="p-3.5 bg-[var(--bg-surface)] flex flex-col gap-1 transition-colors duration-150 hover:bg-[var(--status-ok-bg)]/35">
            <span className="text-[12px] text-[var(--text-secondary)]">成功数</span>
            <strong
              data-testid="usage-successful"
              className="font-mono text-[20px] leading-tight font-semibold text-[var(--status-ok)] tabular-nums"
            >
              {usage?.successful ?? "—"}
            </strong>
          </div>
          <div className="p-3.5 bg-[var(--bg-surface)] border-l border-[var(--border-subtle)]/80 flex flex-col gap-1 transition-colors duration-150 hover:bg-[var(--status-err-bg)]/35">
            <span className="text-[12px] text-[var(--text-secondary)]">失败数</span>
            <strong
              data-testid="usage-failed"
              className="font-mono text-[20px] leading-tight font-semibold text-[var(--status-err)] tabular-nums"
            >
              {usage?.failed ?? "—"}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}
