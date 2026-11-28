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
import { Badge, Button, EmptyState, Skeleton, Tooltip, cn } from "../components/ui";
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
  const [command, setCommand] = useState<{ id: string; text: string } | null>(null);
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
      setCommand({ id: skill.id, text: result.command });
      if (await copyText(result.command)) toast.success("安装命令已复制，请在本机终端执行");
      else setError("无法自动复制，请手动复制下面的安装命令");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCopying(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-[#111827] flex flex-col">
      {/* Top website navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB]/80 bg-white/80 backdrop-blur-xl">
        <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <a
              href="#/skills"
              className="flex items-center gap-2.5 text-[#111827] hover:opacity-90 transition-opacity"
            >
              <span
                aria-hidden="true"
                className="inline-grid place-items-center h-8 w-8 rounded-[9px] bg-[#18181B] text-white shadow-[var(--shadow-xs)] shrink-0"
              >
                <Boxes size={17} strokeWidth={1.75} />
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.02em]">Agent Hub</span>
            </a>

            <nav aria-label="站点导航" className="hidden min-[640px]:flex items-center gap-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F3F4F6] text-[13px] font-medium text-[#111827]">
                <Sparkles size={13} strokeWidth={1.75} className="text-[#2563EB]" />
                <span>Skills 广场</span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user && (
              <span className="hidden min-[640px]:inline-flex items-center gap-1.5 text-[13px] text-[#4B5563]">
                <UserRound size={14} strokeWidth={1.75} className="text-[#5B6270]" />
                <span className="max-w-[140px] truncate">{user.username}</span>
              </span>
            )}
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
          className="relative overflow-hidden border-b border-[#E5E7EB] bg-white"
          style={{
            backgroundImage:
              "radial-gradient(60% 90% at 50% -10%, rgba(37, 99, 235, 0.09) 0%, rgba(255, 255, 255, 0) 70%), radial-gradient(#E5E7EB 1px, transparent 1px)",
            backgroundSize: "100% 100%, 24px 24px",
          }}
        >
          <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 pt-14 pb-12 max-[768px]:pt-10 max-[768px]:pb-9 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DBEAFE] bg-[#EFF6FF]/90 px-3.5 py-1 text-[12px] font-medium text-[#1D4ED8] shadow-[var(--shadow-xs)]">
              <Sparkles size={13} strokeWidth={1.75} />
              <span>开箱即用的 Agent 工作流能力市场</span>
            </div>

            <h1 className="mt-5 text-[42px] max-[768px]:text-[30px] font-bold tracking-[-0.035em] leading-[1.15] text-[#09090B]">
              Skills 广场
            </h1>

            <p className="mt-3.5 mx-auto max-w-[54ch] text-[15px] max-[768px]:text-[14px] leading-relaxed text-[#4B5563]">
              发现管理员精选的开源与团队专属能力，一键复制命令，直接安装到你的本地 AI Agent。
            </p>

            {/* Centered Hero command/search bar */}
            <div className="mt-8 mx-auto max-w-[760px]">
              <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl border border-[#D4D8E2] bg-white shadow-[0_10px_30px_-10px_rgba(15,23,42,0.10)] focus-within:border-[#2563EB] focus-within:ring-4 focus-within:ring-[#2563EB]/10 transition-all">
                <div className="relative flex-1 min-w-[200px] flex items-center">
                  <Search
                    size={17}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 text-[#5B6270]"
                  />
                  <input
                    type="search"
                    aria-label="搜索 Skills"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索技能名称、场景描述或 GitHub 来源…"
                    className="w-full h-11 pl-10 pr-9 bg-transparent text-[14px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      onClick={() => setQuery("")}
                      className="absolute right-2 inline-grid place-items-center h-6 w-6 rounded-full text-[#5B6270] hover:text-[#111827] hover:bg-[#EEF0F4] cursor-pointer"
                    >
                      <X size={13} strokeWidth={2} />
                    </button>
                  )}
                </div>

                <div className="hidden min-[640px]:block h-6 w-px bg-[#E5E7EB]" aria-hidden="true" />

                <label className="inline-flex items-center gap-2 pl-2 pr-1 max-[640px]:w-full max-[640px]:justify-between max-[640px]:border-t max-[640px]:border-[#EEF0F4] max-[640px]:pt-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5B6270] whitespace-nowrap">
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
                        setCommand(null);
                      }}
                      className="appearance-none h-9 rounded-xl border border-[#E2E5EC] bg-[#F5F6F8] pl-3 pr-8 text-[13px] font-medium text-[#111827] hover:bg-[#EEF0F4] focus:outline-none focus:border-[#2563EB] disabled:opacity-50 cursor-pointer"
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
                      className="pointer-events-none absolute right-2.5 text-[#5B6270]"
                    />
                  </span>
                </label>
              </div>

              {/* Quick stats strip */}
              {!loading && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] text-[#5B6270]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" aria-hidden="true" />
                    <span>已收录 <strong className="font-mono text-[#111827]">{skills.length}</strong> 项精选能力</span>
                  </span>
                  {repoFilters.length > 0 && (
                    <span>来自 <strong className="font-mono text-[#111827]">{repoFilters.length}</strong> 个代码仓库</span>
                  )}
                  <span>通过 <code className="font-mono text-[11px] bg-[#F3F4F6] px-1.5 py-0.5 rounded text-[#111827]">npx skills</code> 一键安装</span>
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
              className="mb-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]"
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
                    "px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer",
                    sourceFilter === "all"
                      ? "bg-[#18181B] text-white"
                      : "bg-white border border-[#E2E5EC] text-[#4B5563] hover:text-[#111827] hover:border-[#CBD2DF]",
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
                        "px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer",
                        sourceFilter === repo
                          ? "bg-[#18181B] text-white"
                          : "bg-white border border-[#E2E5EC] text-[#4B5563] hover:text-[#111827] hover:border-[#CBD2DF]",
                      )}
                    >
                      {repo} ({count})
                    </button>
                  ))}
              </div>

              <span className="text-[12px] text-[#5B6270] tabular-nums">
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
                const copiedThis = command?.id === skill.id;
                return (
                  <article
                    key={skill.id}
                    aria-label={skill.name}
                    className="group min-w-0 flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#CBD2DF] hover:shadow-[0_12px_28px_-12px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          aria-hidden="true"
                          className="inline-grid place-items-center h-9 w-9 rounded-xl bg-gradient-to-br from-[#F4F6FA] to-[#E8EDF7] border border-[#E2E8F0] text-[#1D4ED8] shrink-0"
                        >
                          <FolderCode size={17} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#111827] leading-snug break-words">
                              {skill.name}
                            </h2>
                            {skill.visibility === "restricted" && (
                              <Badge tone="info">
                                <Lock size={11} strokeWidth={1.75} />
                                <span>特殊条目</span>
                              </Badge>
                            )}
                          </div>
                          <a
                            href={skill.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 max-w-full text-[12px] text-[#5B6270] hover:text-[#2563EB] transition-colors"
                          >
                            <span className="truncate">{formatRepoLabel(skill.sourceUrl)}</span>
                            <ExternalLink size={11} strokeWidth={1.75} className="shrink-0" />
                          </a>
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-[13.5px] text-[#4B5563] leading-relaxed line-clamp-3 break-words min-h-[42px]">
                      {skill.description || "暂无能力说明"}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-[11.5px] font-mono text-[#5B6270]">
                      <span className="inline-flex items-center max-w-full truncate rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[#374151]">
                        {skill.repoRelativeDir}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[#374151]">
                        <GitBranch size={11} strokeWidth={1.75} className="text-[#6B7280]" />
                        {skill.ref ?? "默认分支"}
                      </span>
                      <Tooltip
                        content={`快照 ${skill.commitSha.slice(0, 12)} · ${formatDateTime(skill.parsedAt)}`}
                      >
                        <span className="ml-auto text-[11px] text-[#6B7280] tabular-nums">
                          @{skill.commitSha.slice(0, 7)}
                        </span>
                      </Tooltip>
                    </div>

                    {skill.refreshStatus !== "ready" && (
                      <div className="mt-3.5 flex items-center gap-1.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#B45309]">
                        <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0" />
                        <span>最近刷新未完成，当前展示上次完整快照。</span>
                      </div>
                    )}

                    <div className="mt-5 pt-4 border-t border-[#F1F3F5] flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12px] text-[#6B7280]">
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
                          <Check size={13} strokeWidth={2} className="text-[#15803D]" />
                        ) : (
                          <Copy size={13} strokeWidth={1.75} />
                        )}
                        <span>复制安装命令</span>
                      </Button>
                    </div>

                    {copiedThis && command && (
                      <div className="mt-3.5 overflow-hidden rounded-xl border border-[#27272A] bg-[#18181B]">
                        <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 text-[11px] text-[#A1A1AA]">
                          <span className="inline-flex items-center gap-1.5 font-mono">
                            <Terminal size={11} strokeWidth={1.75} />
                            <span>Terminal</span>
                          </span>
                          <span className="text-[#4ADE80]">已复制</span>
                        </div>
                        <pre className="max-w-full overflow-x-auto px-3.5 py-2.5 text-[12px] font-mono text-[#F4F4F5] leading-relaxed">
                          {command.text}
                        </pre>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="max-w-[1200px] mx-auto px-6 max-[768px]:px-4 py-6 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#6B7280]">
          <div className="flex items-center gap-2">
            <Boxes size={14} strokeWidth={1.75} className="text-[#18181B]" />
            <span className="font-medium text-[#374151]">Agent Hub</span>
            <span>· 自托管 Agent 能力中台</span>
          </div>
          <span>公开 Skills 免登录浏览 · MCP 服务与授权管理请进入工作台</span>
        </div>
      </footer>
    </div>
  );
}
