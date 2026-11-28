import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FolderCode,
  GitBranch,
  Lock,
  Search,
  Sparkles,
  Terminal,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, Skeleton, ThemeToggle, Tooltip, cn } from "../components/ui";
import { api, errorMessage, formatDateTime, isAbortError } from "../lib/api";
import { copyText } from "../lib/clipboard";
import { formatRepoLabel } from "../lib/skills";
import type { SessionUser } from "../types";
import type { PlazaSkill } from "../types/skills";

export function SkillsPage({
  user,
  onWorkspace,
}: {
  user: SessionUser | null;
  onWorkspace: () => void;
}) {
  const [skills, setSkills] = useState<PlazaSkill[]>([]);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copying, setCopying] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [agents, setAgents] = useState<string[]>([]);
  const [agent, setAgent] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void api<{ skills: PlazaSkill[]; agents: string[] }>("/api/skills", { signal: controller.signal })
      .then((result) => {
        setSkills(result.skills);
        setAgents(result.agents);
      })
      .catch((reason) => {
        if (!isAbortError(reason)) setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user?.id]);

  const repoFilters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const skill of skills) {
      const repo = formatRepoLabel(skill.sourceUrl);
      counts.set(repo, (counts.get(repo) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [skills]);

  const needle = query.toLowerCase().trim();
  const visible = useMemo(
    () =>
      skills.filter((skill) => {
        if (sourceFilter !== "all" && formatRepoLabel(skill.sourceUrl) !== sourceFilter) {
          return false;
        }
        if (!needle) return true;
        return `${skill.name} ${skill.description} ${skill.sourceUrl}`.toLowerCase().includes(needle);
      }),
    [skills, sourceFilter, needle],
  );

  const copyCommand = async (skill: PlazaSkill) => {
    setCopying(skill.id);
    setError("");
    try {
      const result = await api<{ command: string }>(
        `/api/skills/${skill.id}/command${agent ? `?agent=${encodeURIComponent(agent)}` : ""}`,
      );
      if (await copyText(result.command)) {
        setCopiedId(skill.id);
        toast.success("安装命令已复制，请在本机终端执行");
      } else {
        setError(`无法自动复制，请手动执行：${result.command}`);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCopying(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Top website navigation */}
      <header
        style={{ backgroundColor: "var(--bg-glass)" }}
        className="sticky top-0 z-30 border-b border-[var(--border-subtle)] backdrop-blur-xl"
      >
        <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <a
              href="#/skills"
              className="flex items-center gap-2.5 text-[var(--text-primary)] hover:opacity-90 transition-opacity"
            >
              <span
                aria-hidden="true"
                style={{ background: "var(--brand-gradient)" }}
                className="inline-grid place-items-center h-8 w-8 rounded-[9px] text-white shadow-[var(--primary-shadow)] shrink-0"
              >
                <Boxes size={17} strokeWidth={1.75} />
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.02em]">Agent Hub</span>
            </a>

            <nav aria-label="站点导航" className="hidden min-[640px]:flex items-center gap-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[13px] font-medium text-[var(--accent-text)]">
                <Sparkles size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
                <span>Skills 广场</span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user && (
              <span className="hidden min-[640px]:inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] mr-1">
                <UserRound size={14} strokeWidth={1.75} className="text-[var(--text-tertiary)]" />
                <span className="max-w-[140px] truncate">{user.username}</span>
              </span>
            )}
            <ThemeToggle className="rounded-full" />
            <Button variant="primary" size="sm" onClick={onWorkspace} className="rounded-full px-4">
              <span>{user ? "进入工作台" : "登录"}</span>
              <ArrowRight size={14} strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        {/* Centered website Hero section */}
        <section
          className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          style={{
            backgroundImage: "var(--hero-glow), var(--hero-dots)",
            backgroundSize: "100% 100%, 24px 24px",
          }}
        >
          <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 pt-14 pb-12 max-[768px]:pt-10 max-[768px]:pb-9 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-1 text-[12px] font-medium text-[var(--accent-text)] shadow-[var(--shadow-xs)]">
              <Sparkles size={13} strokeWidth={1.75} />
              <span>开箱即用的 Agent 工作流能力市场</span>
            </div>

            <h1 className="mt-5 text-[42px] max-[768px]:text-[30px] font-bold tracking-[-0.035em] leading-[1.15] text-[var(--text-primary)]">
              Skills 广场
            </h1>

            <p className="mt-3.5 mx-auto max-w-[54ch] text-[15px] max-[768px]:text-[14px] leading-relaxed text-[var(--text-secondary)]">
              发现管理员精选的开源与团队专属能力，一键复制命令，直接安装到你的本地 AI Agent。
            </p>

            {/* Centered Hero command/search bar */}
            <div className="mt-8 mx-auto max-w-[760px]">
              <div
                style={{ boxShadow: "var(--search-shadow)" }}
                className="flex flex-wrap items-center gap-2 p-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] focus-within:border-[var(--border-focus)] focus-within:ring-4 focus-within:ring-[var(--accent-soft)] transition-[border-color,box-shadow]"
              >
                <div className="relative flex-1 min-w-[200px] flex items-center">
                  <Search
                    size={17}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 text-[var(--text-tertiary)]"
                  />
                  <input
                    type="search"
                    aria-label="搜索 Skills"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索技能名称、场景描述或 GitHub 来源…"
                    className="w-full h-11 pl-10 pr-9 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      onClick={() => setQuery("")}
                      className="absolute right-2 inline-grid place-items-center h-6 w-6 rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <X size={13} strokeWidth={2} />
                    </button>
                  )}
                </div>

                <div
                  className="hidden min-[640px]:block h-6 w-px bg-[var(--border-subtle)]"
                  aria-hidden="true"
                />

                <label className="inline-flex items-center gap-2 pl-2 pr-1 max-[640px]:w-full max-[640px]:justify-between max-[640px]:border-t max-[640px]:border-[var(--border-divider)] max-[640px]:pt-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-tertiary)] whitespace-nowrap">
                    <Terminal size={13} strokeWidth={1.75} />
                    <span>目标 Agent</span>
                  </span>
                  <span className="relative inline-flex items-center">
                    <select
                      aria-label="安装目标 Agent"
                      value={agent}
                      disabled={Boolean(copying)}
                      onChange={(event) => {
                        setAgent(event.target.value);
                        setCopiedId(null);
                      }}
                      className="appearance-none h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-3 pr-8 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] focus:outline-none focus:border-[var(--border-focus)] disabled:opacity-50 cursor-pointer"
                    >
                      <option value="">本地 CLI 自动选择</option>
                      {agents.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      strokeWidth={1.75}
                      className="pointer-events-none absolute right-2.5 text-[var(--text-tertiary)]"
                    />
                  </span>
                </label>
              </div>

              {/* Quick stats strip */}
              {!loading && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] text-[var(--text-tertiary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-ok)]" aria-hidden="true" />
                    <span>
                      已收录 <strong className="font-mono text-[var(--text-primary)]">{skills.length}</strong> 项精选能力
                    </span>
                  </span>
                  {repoFilters.length > 0 && (
                    <span>
                      来自 <strong className="font-mono text-[var(--text-primary)]">{repoFilters.length}</strong> 个代码仓库
                    </span>
                  )}
                  <span>
                    通过{" "}
                    <code className="font-mono text-[11px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.5 rounded text-[var(--text-primary)]">
                      npx skills
                    </code>{" "}
                    一键安装
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Catalog grid section */}
        <section className="flex-1 w-full max-w-[1200px] mx-auto px-6 max-[768px]:px-4 py-10 max-[768px]:py-7">
          {error && (
            <p
              role="alert"
              className="mb-6 rounded-xl border border-[var(--status-err-border)] bg-[var(--status-err-bg)] px-4 py-3 text-[13px] text-[var(--status-err)]"
            >
              {error}
            </p>
          )}

          {!loading && skills.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSourceFilter("all")}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer",
                    sourceFilter === "all"
                      ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-[var(--primary-shadow)]"
                      : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]",
                  )}
                >
                  全部来源 ({skills.length})
                </button>
                {repoFilters.length > 1 &&
                  repoFilters.map(([repo, count]) => (
                    <button
                      key={repo}
                      type="button"
                      onClick={() => setSourceFilter(repo)}
                      className={cn(
                        "px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer",
                        sourceFilter === repo
                          ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-[var(--primary-shadow)]"
                          : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]",
                      )}
                    >
                      {repo} ({count})
                    </button>
                  ))}
              </div>

              <span className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                显示 {visible.length} 项结果
              </span>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] max-[400px]:grid-cols-1 gap-5">
              <Skeleton className="h-56 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
            </div>
          ) : !visible.length ? (
            <EmptyState
              icon={<Sparkles size={20} strokeWidth={1.75} />}
              title={query || sourceFilter !== "all" ? "没有匹配的 Skills" : "暂无已发布的 Skills"}
              description={
                query || sourceFilter !== "all"
                  ? "尝试更换关键词，或重置筛选查看全部已发布能力。"
                  : "管理员在工作台「Skills 来源」解析并发布后，将在这里展示。"
              }
              action={
                query || sourceFilter !== "all" ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setSourceFilter("all");
                    }}
                  >
                    重置筛选
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] max-[400px]:grid-cols-1 gap-5 items-start">
              {visible.map((skill) => {
                const pinnedCommit = Boolean(skill.ref && /^[a-f0-9]{40}$/i.test(skill.ref));
                const copiedThis = copiedId === skill.id;
                return (
                  <article
                    key={skill.id}
                    aria-label={skill.name}
                    className="group min-w-0 flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-xs)] hover:border-[var(--accent-border)] hover:shadow-[var(--card-hover-shadow)] hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          aria-hidden="true"
                          style={{ background: "var(--brand-soft-gradient)" }}
                          className="inline-grid place-items-center h-9 w-9 rounded-xl border border-[var(--accent-border)] text-[var(--accent)] shrink-0"
                        >
                          <FolderCode size={17} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-snug break-words">
                              {skill.name}
                            </h2>
                            {skill.visibility === "restricted" && (
                              <Badge tone="info">
                                <Lock size={11} strokeWidth={1.75} />
                                <span>特殊条目</span>
                              </Badge>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <a
                              href={skill.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 min-w-0 text-[12px] text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-colors"
                            >
                              <span className="truncate">{formatRepoLabel(skill.sourceUrl)}</span>
                              <ExternalLink size={11} strokeWidth={1.75} className="shrink-0" />
                            </a>
                            <Tooltip
                              content={`快照 ${skill.commitSha.slice(0, 12)} · ${formatDateTime(skill.parsedAt)}`}
                            >
                              <span className="text-[11px] font-mono text-[var(--text-tertiary)] tabular-nums shrink-0">
                                @{skill.commitSha.slice(0, 7)}
                              </span>
                            </Tooltip>
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-[13.5px] text-[var(--text-secondary)] leading-relaxed line-clamp-3 break-words min-h-[42px]">
                      {skill.description || "暂无能力说明"}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-[11.5px] font-mono text-[var(--text-secondary)]">
                      <span className="inline-flex items-center max-w-full truncate rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-2 py-0.5">
                        {skill.repoRelativeDir}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-2 py-0.5">
                        <GitBranch size={11} strokeWidth={1.75} className="text-[var(--text-tertiary)]" />
                        {skill.ref ?? "默认分支"}
                      </span>
                    </div>

                    {skill.refreshStatus !== "ready" && (
                      <div className="mt-3.5 flex items-center gap-1.5 rounded-xl border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[12px] text-[var(--status-warn)]">
                        <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0" />
                        <span>最近刷新未完成，当前展示上次完整快照。</span>
                      </div>
                    )}

                    <div className="mt-5 pt-4 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12px] text-[var(--text-tertiary)]">
                        {pinnedCommit ? "安装固定于指定提交" : "安装跟随来源分支"}
                      </span>
                      <Button
                        size="sm"
                        variant={copiedThis ? "secondary" : "primary"}
                        disabled={Boolean(copying)}
                        loading={copying === skill.id}
                        onClick={() => void copyCommand(skill)}
                        className="rounded-lg"
                      >
                        {copiedThis ? (
                          <Check size={13} strokeWidth={2} className="text-[var(--status-ok)]" />
                        ) : (
                          <Copy size={13} strokeWidth={1.75} />
                        )}
                        <span>复制安装命令</span>
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 py-6 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[var(--text-tertiary)]">
          <div className="flex items-center gap-2">
            <Boxes size={14} strokeWidth={1.75} className="text-[var(--accent)]" />
            <span className="font-medium text-[var(--text-primary)]">Agent Hub</span>
            <span>· 自托管 Agent 能力中台</span>
          </div>
          <span>公开 Skills 免登录浏览 · MCP 服务与授权管理请进入工作台</span>
        </div>
      </footer>
    </div>
  );
}
