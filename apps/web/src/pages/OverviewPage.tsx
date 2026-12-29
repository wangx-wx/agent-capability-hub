import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw, Server, Shield, Terminal, Users } from "lucide-react";
import { api, isAbortError, resolveMcpOrigin } from "../lib/api";
import { buildMcpClientSnippet, MCP_CLIENT_OPTIONS, type McpClientTab } from "../lib/mcpConfig";
import type { HealthState } from "../hooks/useHealth";
import { PageHeader } from "../components/layout/PageHeader";
import { UsageCard } from "../components/UsageCard";
import { Badge, Button, CopyButton, SegmentedControl, Skeleton, cn } from "../components/ui";
import type { ApiKey, Role, Service, SessionUser, User, ViewId } from "../types";

interface OverviewPageProps {
  user: SessionUser;
  health: HealthState;
  healthRefreshing: boolean;
  mcpOrigin?: string;
  onRefreshHealth: () => Promise<void> | void;
  onNavigate: (view: ViewId) => void;
}

export function OverviewPage({
  user,
  health,
  healthRefreshing,
  mcpOrigin,
  onRefreshHealth,
  onNavigate,
}: OverviewPageProps) {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(true);
  const [adminSummary, setAdminSummary] = useState<{
    servicesTotal: number;
    servicesEnabled: number;
    usersTotal: number;
    usersActive: number;
    customRoles: number;
  } | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [clientTab, setClientTab] = useState<McpClientTab>("claude");

  useEffect(() => {
    const controller = new AbortController();
    setKeysLoading(true);
    const keyReq = api<{ keys: ApiKey[] }>("/api/keys", { signal: controller.signal })
      .then((result) => setKeys(result.keys))
      .catch((reason) => {
        if (!isAbortError(reason)) setKeys([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setKeysLoading(false);
      });

    const adminReq = user.isAdmin
      ? Promise.all([
          api<{ services: Service[] }>("/api/admin/services", { signal: controller.signal }),
          api<{ users: User[] }>("/api/admin/users", { signal: controller.signal }),
          api<{ roles: Role[] }>("/api/admin/roles", { signal: controller.signal }),
        ])
          .then(([sRes, uRes, rRes]) => {
            setAdminSummary({
              servicesTotal: sRes.services.length,
              servicesEnabled: sRes.services.filter((s) => s.enabled).length,
              usersTotal: uRes.users.length,
              usersActive: uRes.users.filter((u) => u.active).length,
              customRoles: rRes.roles.filter((r) => !r.isAdmin).length,
            });
          })
          .catch(() => undefined)
      : Promise.resolve();

    void Promise.all([keyReq, adminReq]);
    return () => controller.abort();
  }, [refreshToken, user.isAdmin]);

  const nowIso = new Date().toISOString();
  const activeKeyCount = keys.filter(
    (key) => !key.revokedAt && (!key.expiresAt || key.expiresAt > nowIso),
  ).length;
  const mcpEndpoint = `${mcpOrigin ?? resolveMcpOrigin()}/mcp`;

  const apiBadge =
    health.status === "loading"
      ? { tone: "warn" as const, label: "检查中", pulse: true }
      : health.status === "ok"
        ? { tone: "ok" as const, label: "运行正常", pulse: false }
        : { tone: "err" as const, label: "服务不可用", pulse: false };

  const dbBadge =
    health.database === "loading"
      ? { tone: "warn" as const, label: "检查中", pulse: true }
      : health.database === "ok"
        ? { tone: "ok" as const, label: "已连接", pulse: false }
        : { tone: "err" as const, label: "不可用", pulse: false };

  const snippetContent = buildMcpClientSnippet(clientTab, mcpEndpoint);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={`欢迎，${user.username}`}
        description={
          user.isAdmin
            ? "查看本地实例运行状态、个人正式调用统计与平台规模，并快速进入服务、授权与审计管理。"
            : "查看本地实例状态、个人正式调用统计，并获取你的 Agent MCP 网关接入配置。"
        }
        actions={
          <Button
            variant="secondary"
            disabled={healthRefreshing}
            aria-label="刷新状态"
            onClick={() => {
              void onRefreshHealth();
              setRefreshToken((v) => v + 1);
            }}
          >
            <RefreshCw
              size={14}
              strokeWidth={1.75}
              className={cn(healthRefreshing && "animate-spin")}
            />
            <span>刷新状态</span>
          </Button>
        }
        className="mb-0"
      />

      {user.isAdmin && (
        <div className="grid grid-cols-3 max-[768px]:grid-cols-1 gap-4">
          <div className="group relative overflow-hidden rounded-[12px] border border-[var(--border-subtle)]/90 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--accent-soft)]/35 p-4 shadow-[var(--shadow-xs)] flex items-center justify-between gap-3 transition-[transform,box-shadow,border-color] duration-200 ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--card-hover-shadow)]">
            <div className="flex items-center gap-3">
              <span className="inline-grid place-items-center h-9 w-9 rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]/60 transition-transform duration-200 ease-[var(--ease-standard)] group-hover:scale-[1.04]">
                <Server size={18} strokeWidth={1.75} />
              </span>
              <div>
                <div className="text-[12px] text-[var(--text-secondary)]">MCP 服务</div>
                {adminSummary ? (
                  <div className="font-mono text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {adminSummary.servicesEnabled} / {adminSummary.servicesTotal} 已启用
                  </div>
                ) : (
                  <Skeleton className="mt-1 h-5 w-24" />
                )}
              </div>
            </div>
            <Button size="sm" variant="ghost" className="group/btn" onClick={() => onNavigate("services")}>
              <span>管理</span>
              <ArrowRight size={13} strokeWidth={1.75} className="transition-transform duration-150 group-hover/btn:translate-x-0.5" />
            </Button>
          </div>

          <div className="group relative overflow-hidden rounded-[12px] border border-[var(--border-subtle)]/90 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--status-ok-bg)]/45 p-4 shadow-[var(--shadow-xs)] flex items-center justify-between gap-3 transition-[transform,box-shadow,border-color] duration-200 ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--card-hover-shadow)]">
            <div className="flex items-center gap-3">
              <span className="inline-grid place-items-center h-9 w-9 rounded-[9px] bg-[var(--status-ok-bg)] text-[var(--status-ok)] ring-1 ring-[var(--status-ok-border)]/70 transition-transform duration-200 ease-[var(--ease-standard)] group-hover:scale-[1.04]">
                <Users size={18} strokeWidth={1.75} />
              </span>
              <div>
                <div className="text-[12px] text-[var(--text-secondary)]">平台用户</div>
                {adminSummary ? (
                  <div className="font-mono text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {adminSummary.usersActive} / {adminSummary.usersTotal} 启用
                  </div>
                ) : (
                  <Skeleton className="mt-1 h-5 w-24" />
                )}
              </div>
            </div>
            <Button size="sm" variant="ghost" className="group/btn" onClick={() => onNavigate("users")}>
              <span>管理</span>
              <ArrowRight size={13} strokeWidth={1.75} className="transition-transform duration-150 group-hover/btn:translate-x-0.5" />
            </Button>
          </div>

          <div className="group relative overflow-hidden rounded-[12px] border border-[var(--border-subtle)]/90 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--status-warn-bg)]/45 p-4 shadow-[var(--shadow-xs)] flex items-center justify-between gap-3 transition-[transform,box-shadow,border-color] duration-200 ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--card-hover-shadow)]">
            <div className="flex items-center gap-3">
              <span className="inline-grid place-items-center h-9 w-9 rounded-[9px] bg-[var(--status-warn-bg)] text-[var(--status-warn)] ring-1 ring-[var(--status-warn-border)]/70 transition-transform duration-200 ease-[var(--ease-standard)] group-hover:scale-[1.04]">
                <Shield size={18} strokeWidth={1.75} />
              </span>
              <div>
                <div className="text-[12px] text-[var(--text-secondary)]">自定义角色</div>
                {adminSummary ? (
                  <div className="font-mono text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {adminSummary.customRoles} 个角色
                  </div>
                ) : (
                  <Skeleton className="mt-1 h-5 w-20" />
                )}
              </div>
            </div>
            <Button size="sm" variant="ghost" className="group/btn" onClick={() => onNavigate("roles")}>
              <span>授权</span>
              <ArrowRight size={13} strokeWidth={1.75} className="transition-transform duration-150 group-hover/btn:translate-x-0.5" />
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-[1.25fr_1fr] max-[1024px]:grid-cols-1 gap-4">
        <div className="rounded-[12px] border border-[var(--border-subtle)]/90 bg-[var(--bg-surface)]/95 p-5 shadow-[var(--shadow-xs)] flex flex-col gap-3 transition-[border-color,box-shadow] duration-200 hover:border-[var(--border-strong)]/80">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">实例运行状态</h2>
          <div className="divide-y divide-[var(--border-divider)]">
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <strong className="block text-[13px] font-semibold text-[var(--text-primary)]">API 服务</strong>
                <small className="text-[12px] text-[var(--text-secondary)]">Express · 本地服务进程</small>
              </div>
              <Badge tone={apiBadge.tone} dot pulse={apiBadge.pulse}>
                {apiBadge.label}
              </Badge>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <strong className="block text-[13px] font-semibold text-[var(--text-primary)]">数据库</strong>
                <small className="text-[12px] text-[var(--text-secondary)]">SQLite · 单实例持久化</small>
              </div>
              <Badge tone={dbBadge.tone} dot pulse={dbBadge.pulse}>
                {dbBadge.label}
              </Badge>
            </div>

            <div className="pt-3 flex items-center justify-between gap-4">
              <div>
                <strong className="block text-[13px] font-semibold text-[var(--text-primary)]">有效 API Keys</strong>
                <small className="text-[12px] text-[var(--text-secondary)]">未吊销且未过期的当前可用凭证</small>
              </div>
              {keysLoading ? (
                <Skeleton className="h-6 w-10" />
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[18px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {activeKeyCount}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => onNavigate("keys")}>
                    管理 Keys
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        <UsageCard refreshToken={refreshToken} />
      </div>

      <div className="rounded-[12px] border border-[var(--border-subtle)]/90 bg-[var(--bg-surface)]/95 p-5 shadow-[var(--shadow-xs)] flex flex-col gap-4 transition-[border-color,box-shadow] duration-200 hover:border-[var(--border-strong)]/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">MCP 客户端接入</h2>
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
              使用你的 API Key 作为 Bearer 凭证连接网关；工具列表按角色授权过滤，服务目录授权不会自动开放子工具。
            </p>
          </div>
          <SegmentedControl<McpClientTab>
            aria-label="选择客户端接入示例"
            value={clientTab}
            onValueChange={setClientTab}
            options={MCP_CLIENT_OPTIONS}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-3.5 py-2.5 transition-colors duration-150 hover:border-[var(--border-strong)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Terminal size={16} strokeWidth={1.75} className="text-[var(--accent)] shrink-0" />
            <code className="font-mono text-[13px] font-medium text-[var(--text-primary)] break-all">
              {mcpEndpoint}
            </code>
          </div>
          <CopyButton size="sm" value={mcpEndpoint} label="复制地址" ariaLabel="复制 MCP 地址" />
        </div>

        <div key={clientTab} className="relative ach-page-in">
          <pre className="m-0 overflow-x-auto rounded-[9px] border border-[var(--border-code)] bg-[var(--bg-code)] text-[var(--text-code)] p-4 font-mono text-[12px] leading-relaxed">
            {snippetContent}
          </pre>
          <div className="mt-2 flex justify-end">
            <CopyButton size="sm" value={snippetContent} label="复制配置片段" ariaLabel="复制配置片段" />
          </div>
        </div>
      </div>
    </section>
  );
}
