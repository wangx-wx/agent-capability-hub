import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  GitBranch,
  Lock,
  Sparkles,
  Terminal,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, SearchInput, Skeleton, Tag, Tooltip } from "../components/ui";
import { api, errorMessage, formatDateTime, isAbortError } from "../lib/api";
import { copyText } from "../lib/clipboard";
import { formatRepoLabel } from "../lib/skills";
import type { SessionUser } from "../types";
import type { PlazaSkill } from "../types/skills";

export function SkillsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const [skills, setSkills] = useState<PlazaSkill[]>([]);
  const [query, setQuery] = useState("");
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

  const needle = query.toLowerCase().trim();
  const visible = skills.filter((skill) =>
    `${skill.name} ${skill.description} ${skill.sourceUrl}`.toLowerCase().includes(needle),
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
    <main className="min-h-screen bg-[#F5F6F8] text-[#111827] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E2E5EC] bg-white/85 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-6 max-[768px]:px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="inline-grid place-items-center h-8 w-8 rounded-[var(--radius-sm)] bg-[#18181B] text-white shrink-0"
            >
              <Boxes size={17} strokeWidth={1.75} />
            </span>
            <span className="text-[14px] font-semibold tracking-tight text-[#111827]">Agent Hub</span>
            <span className="text-[#CBD2DF] max-[480px]:hidden">/</span>
            <span className="text-[13px] text-[#5B6270] truncate max-[480px]:hidden">Skills 广场</span>
          </div>

          <Button variant={user ? "primary" : "secondary"} size="sm" onClick={onWorkspace}>
            <span>{user ? "进入工作台" : "登录工作台"}</span>
            <ArrowRight size={14} strokeWidth={1.75} />
          </Button>
        </div>
      </header>

      <div className="border-b border-[#E2E5EC] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 max-[768px]:px-4 py-8 max-[768px]:py-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E5EC] bg-[#F5F6F8] px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563] mb-2.5">
                <Sparkles size={12} strokeWidth={1.75} className="text-[#2563EB]" />
                <span>精选 Agent 能力目录</span>
              </div>
              <h1 className="text-[26px] max-[768px]:text-[22px] font-semibold tracking-[-0.02em] text-[#111827] leading-tight">
                Skills 广场
              </h1>
              <p className="mt-1.5 text-[14px] text-[#4B5563] max-w-[60ch]">
                发现管理员精选的工作流能力，一键复制命令并从来源仓库安装到你的 Agent。
              </p>
            </div>

            {!loading && skills.length > 0 && (
              <span className="text-[12px] text-[#5B6270] tabular-nums shrink-0">
                共 {visible.length} / {skills.length} 项能力
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <SearchInput
              aria-label="搜索 Skills"
              value={query}
              onValueChange={setQuery}
              placeholder="搜索名称、描述或来源…"
              className="flex-1 min-w-[220px] max-w-[480px]"
            />

            <label className="inline-flex items-center gap-2 text-[12px] text-[#4B5563]">
              <Terminal size={14} strokeWidth={1.75} className="text-[#5B6270] shrink-0" />
              <span className="whitespace-nowrap">安装目标 Agent</span>
              <span className="relative inline-flex items-center">
                <select
                  aria-label="安装目标 Agent"
                  value={agent}
                  disabled={Boolean(copying)}
                  onChange={(event) => {
                    setAgent(event.target.value);
                    setCommand(null);
                  }}
                  className="appearance-none h-9 rounded-[var(--radius-sm)] border border-[#CBD2DF] bg-white pl-3 pr-8 text-[13px] text-[#111827] shadow-[var(--shadow-xs)] hover:border-[#9CA3AF] focus:outline-none focus:border-[#2563EB] disabled:opacity-50 cursor-pointer"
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
        </div>
      </div>

      <div className="flex-1 w-full max-w-[1280px] mx-auto px-6 max-[768px]:px-4 py-7">
        {error && (
          <p
            role="alert"
            className="mb-5 rounded-[var(--radius-sm)] border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-[13px] text-[#B91C1C]"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(330px,1fr))] gap-4">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
          </div>
        ) : !visible.length ? (
          <EmptyState
            icon={<Sparkles size={20} strokeWidth={1.75} />}
            title={query ? "没有匹配的 Skills" : "暂无已发布的 Skills"}
            description={
              query
                ? "尝试更换关键词，或清空搜索查看全部已发布能力。"
                : "管理员在「Skills 来源」解析并发布后，将在这里展示。"
            }
            action={
              query ? (
                <Button variant="secondary" onClick={() => setQuery("")}>
                  清空筛选
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(330px,1fr))] max-[400px]:grid-cols-1 gap-4 items-start">
            {visible.map((skill) => {
              const pinnedCommit = Boolean(skill.ref && /^[a-f0-9]{40}$/i.test(skill.ref));
              const copiedThis = command?.id === skill.id;
              return (
                <article
                  key={skill.id}
                  aria-label={skill.name}
                  className="min-w-0 flex flex-col rounded-[var(--radius-md)] border border-[#E2E5EC] bg-white p-5 shadow-[var(--shadow-xs)] hover:border-[#CBD2DF] hover:shadow-[var(--shadow-sm)] transition-all duration-150"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-[#111827] leading-snug break-words">
                          {skill.name}
                        </h2>
                        {skill.visibility === "restricted" && (
                          <Badge tone="info">
                            <Lock size={11} strokeWidth={1.75} />
                            <span>特殊条目</span>
                          </Badge>
                        )}
                      </div>
                    </div>

                    <a
                      href={skill.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 max-w-[160px] rounded-full border border-[#E2E5EC] bg-[#F5F6F8] px-2 py-0.5 text-[11px] font-medium text-[#4B5563] hover:text-[#2563EB] hover:border-[#BFDBFE] transition-colors shrink-0"
                    >
                      <span className="truncate">{formatRepoLabel(skill.sourceUrl)}</span>
                      <ExternalLink size={10} strokeWidth={1.75} className="shrink-0" />
                    </a>
                  </div>

                  <p className="mt-2.5 text-[13px] text-[#4B5563] leading-relaxed line-clamp-3 break-words flex-1">
                    {skill.description || "暂无说明"}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <Tag mono className="max-w-full truncate">
                      {skill.repoRelativeDir}
                    </Tag>
                    <Tag mono>
                      <GitBranch size={11} strokeWidth={1.75} className="inline mr-1 text-[#5B6270]" />
                      {skill.ref ?? "默认分支"}
                    </Tag>
                    <Tooltip content={`快照 ${skill.commitSha.slice(0, 12)} · ${formatDateTime(skill.parsedAt)}`}>
                      <span className="text-[11px] font-mono text-[#5B6270] tabular-nums ml-auto">
                        @{skill.commitSha.slice(0, 7)}
                      </span>
                    </Tooltip>
                  </div>

                  {skill.refreshStatus !== "ready" && (
                    <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[12px] text-[#B45309]">
                      <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0" />
                      <span>最近刷新未完成，当前展示上次完整快照。</span>
                    </div>
                  )}

                  <div className="mt-4 pt-3.5 border-t border-[#EEF0F4] flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-[12px] text-[#5B6270]">
                      {pinnedCommit ? "安装固定于指定提交" : "安装跟随来源分支"}
                    </span>
                    <Button
                      size="sm"
                      variant={copiedThis ? "secondary" : "primary"}
                      disabled={Boolean(copying)}
                      loading={copying === skill.id}
                      onClick={() => void copyCommand(skill)}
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
                    <pre className="mt-3 max-w-full overflow-x-auto rounded-[var(--radius-sm)] bg-[#18181B] text-[#F4F4F5] px-3 py-2.5 text-[12px] font-mono leading-relaxed">
                      {command.text}
                    </pre>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
