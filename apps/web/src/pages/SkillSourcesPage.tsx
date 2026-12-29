import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, ExternalLink, FolderGit2, GitBranch, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "../components/layout/PageHeader";
import { FilterToolbar } from "../components/layout/FilterToolbar";
import { SkillSourceDrawer } from "../components/domain/SkillSourceDrawer";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  SegmentedControl,
  Skeleton,
  Tag,
  cn,
} from "../components/ui";
import { api, errorMessage, formatDateTime, isAbortError } from "../lib/api";
import { formatRepoLabel, skillSourceStatusMeta } from "../lib/skills";
import type { ManagedSkill, SkillSource, SkillSourceDetails } from "../types/skills";

type SourceStatusFilter = "all" | "ready" | "pending" | "issue";

export function SkillSourcesPage() {
  const [sources, setSources] = useState<SkillSource[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshingList, setRefreshingList] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SourceStatusFilter>("all");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SkillSourceDetails | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [skillQuery, setSkillQuery] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [ref, setRef] = useState("");
  const [subpath, setSubpath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const refreshController = useRef<AbortController | null>(null);

  const loadSources = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshingList(true);
    else setLoadingList(true);
    setError("");
    try {
      const result = await api<{ sources: SkillSource[] }>("/api/admin/skill-sources");
      setSources(result.sources);
    } catch (reason) {
      if (!isAbortError(reason)) setError(errorMessage(reason));
    } finally {
      setLoadingList(false);
      setRefreshingList(false);
    }
  }, []);

  useEffect(() => {
    void loadSources(false);
    return () => {
      refreshController.current?.abort();
    };
  }, [loadSources]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setLoadingDetail(false);
      setSkillQuery("");
      return;
    }
    const controller = new AbortController();
    setDetail(null);
    setLoadingDetail(true);
    setError("");
    void api<SkillSourceDetails>(`/api/admin/skill-sources/${selectedId}`, { signal: controller.signal })
      .then((result) => setDetail(result))
      .catch((reason) => {
        if (!isAbortError(reason)) setError(errorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedId]);

  const filteredSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sources.filter((source) => {
      if (statusFilter === "ready" && source.status !== "ready") return false;
      if (statusFilter === "pending" && source.status !== "pending") return false;
      if (statusFilter === "issue" && source.status !== "error" && source.status !== "incomplete") {
        return false;
      }
      if (!q) return true;
      return `${source.url} ${source.ref ?? ""} ${source.subpath ?? ""}`.toLowerCase().includes(q);
    });
  }, [sources, search, statusFilter]);

  const register = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setModalError("");
    try {
      const result = await api<{ source: SkillSource }>("/api/admin/skill-sources", {
        method: "POST",
        body: JSON.stringify({
          url: url.trim(),
          ...(ref ? { ref: ref.trim() } : {}),
          ...(subpath ? { subpath: subpath.trim() } : {}),
        }),
      });
      setSources((previous) => [...previous, result.source]);
      setSelectedId(result.source.id);
      setModalOpen(false);
      setUrl("");
      setRef("");
      setSubpath("");
      toast.success(`已登记来源 ${formatRepoLabel(result.source.url)}`);
    } catch (reason) {
      setModalError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const refreshDetail = async () => {
    if (!detail) return;
    const controller = new AbortController();
    refreshController.current = controller;
    setBusy(true);
    setError("");
    try {
      const result = await api<SkillSourceDetails>(`/api/admin/skill-sources/${detail.source.id}/refresh`, {
        method: "POST",
        signal: controller.signal,
      });
      setDetail(result);
      setSources((previous) =>
        previous.map((source) => (source.id === result.source.id ? result.source : source)),
      );
      if (result.source.status === "ready") toast.success("来源解析完成，请选择要发布的 Skills");
    } catch (reason) {
      if (!isAbortError(reason)) setError(errorMessage(reason));
    } finally {
      setBusy(false);
      refreshController.current = null;
    }
  };

  const updateSkill = async (
    skill: ManagedSkill,
    change: { published?: boolean; visibility?: ManagedSkill["visibility"] },
  ) => {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ skill: ManagedSkill }>(`/api/admin/skills/${skill.id}`, {
        method: "PATCH",
        body: JSON.stringify(change),
      });
      setDetail((previous) =>
        previous
          ? {
              ...previous,
              skills: previous.skills.map((entry) => (entry.id === skill.id ? result.skill : entry)),
            }
          : previous,
      );
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const selectedSource = detail?.source ?? sources.find((s) => s.id === selectedId) ?? null;

  return (
    <section className="flex flex-col">
      <PageHeader
        title="Skills 来源"
        description="登记 GitHub 来源，解析后选择发布；刷新保留已有发布选择与角色授权。"
        actions={
          <>
            <Button
              variant="secondary"
              disabled={refreshingList}
              onClick={() => void loadSources(true)}
              aria-label="刷新来源列表"
            >
              <RefreshCw
                size={14}
                strokeWidth={1.75}
                className={cn(refreshingList && "animate-spin")}
              />
              <span>刷新</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalError("");
                setModalOpen(true);
              }}
            >
              <Plus size={14} strokeWidth={1.75} />
              <span>登记来源</span>
            </Button>
          </>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-[var(--radius-sm)] border border-[var(--status-err-border)] bg-[var(--status-err-bg)] px-4 py-2.5 text-[13px] text-[var(--status-err)]"
        >
          {error}
        </p>
      )}

      {sources.length > 0 && (
        <FilterToolbar
          left={
            <>
              <SearchInput
                value={search}
                onValueChange={setSearch}
                placeholder="搜索仓库地址、分支或子目录…"
                className="w-72 max-[768px]:w-full"
              />
              <SegmentedControl<SourceStatusFilter>
                aria-label="按解析状态筛选"
                value={statusFilter}
                onValueChange={setStatusFilter}
                options={[
                  { value: "all", label: "全部", count: sources.length },
                  {
                    value: "ready",
                    label: "解析完成",
                    count: sources.filter((s) => s.status === "ready").length,
                  },
                  {
                    value: "pending",
                    label: "待解析",
                    count: sources.filter((s) => s.status === "pending").length,
                  },
                  {
                    value: "issue",
                    label: "异常",
                    count: sources.filter((s) => s.status === "error" || s.status === "incomplete").length,
                  },
                ]}
              />
            </>
          }
          right={
            <span className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
              显示 {filteredSources.length} / {sources.length} 个来源
            </span>
          }
        />
      )}

      {loadingList ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : sources.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 size={20} strokeWidth={1.75} />}
          title="尚未登记任何 Skills 来源"
          description="登记公开 GitHub 仓库或目录地址，解析发现其中的 Skills 后按需发布到广场。"
          action={
            <Button
              variant="primary"
              onClick={() => {
                setModalError("");
                setModalOpen(true);
              }}
            >
              <Plus size={14} strokeWidth={1.75} />
              <span>登记第一个来源</span>
            </Button>
          }
        />
      ) : filteredSources.length === 0 ? (
        <EmptyState
          title="没有匹配的 Skills 来源"
          description="请尝试调整搜索词或解析状态筛选条件。"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            >
              重置筛选
            </Button>
          }
        />
      ) : (
        <div
          aria-label="来源列表"
          className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-4"
        >
          {filteredSources.map((source) => {
            const meta = skillSourceStatusMeta[source.status];
            const active = selectedId === source.id;
            return (
              <div
                key={source.id}
                className={cn(
                  "flex flex-col rounded-[12px] border bg-[var(--bg-surface)]/95 p-4 shadow-[var(--shadow-xs)]",
                  "transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[var(--ease-standard)]",
                  active
                    ? "border-[var(--border-focus)] ring-2 ring-[var(--accent)]/15 shadow-[var(--card-hover-shadow)]"
                    : "border-[var(--border-subtle)]/90 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--card-hover-shadow)]",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(source.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <span className="inline-grid place-items-center h-8 w-8 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0 group-hover:border-[var(--border-strong)]">
                      <GitBranch size={15} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                        {formatRepoLabel(source.url)}
                      </div>
                      <div className="text-[12px] text-[var(--text-tertiary)] truncate">{source.url}</div>
                    </div>
                  </button>
                  <Badge tone={meta.tone} className="shrink-0">
                    {meta.label}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Tag mono>{source.ref || "默认分支"}</Tag>
                  {source.subpath && <Tag mono>/{source.subpath}</Tag>}
                  {source.commitSha && <Tag mono>@{source.commitSha.slice(0, 8)}</Tag>}
                </div>

                {source.error && (
                  <div className="mt-3 flex items-start gap-1.5 rounded-[var(--radius-sm)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-2.5 py-1.5 text-[12px] text-[var(--status-warn)]">
                    <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0 mt-0.5" />
                    <span className="line-clamp-2 break-words">{source.error}</span>
                  </div>
                )}

                <div className="mt-auto pt-3.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--text-tertiary)] truncate">
                    {source.parsedAt ? `解析于 ${formatDateTime(source.parsedAt)}` : "尚未完成解析"}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`打开 ${formatRepoLabel(source.url)}`}
                      className="inline-grid place-items-center h-8 w-8 rounded-[var(--radius-sm)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <ExternalLink size={14} strokeWidth={1.75} />
                    </a>
                    <Button
                      size="sm"
                      variant={source.status === "pending" ? "primary" : "secondary"}
                      onClick={() => setSelectedId(source.id)}
                    >
                      {source.status === "pending" ? "解析与管理" : "管理 Skills"}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SkillSourceDrawer
        open={Boolean(selectedId)}
        source={selectedSource}
        detail={detail}
        loading={loadingDetail}
        busy={busy}
        skillQuery={skillQuery}
        onSkillQueryChange={setSkillQuery}
        onClose={() => setSelectedId(null)}
        onRefresh={() => void refreshDetail()}
        onUpdateSkill={(skill, change) => void updateSkill(skill, change)}
      />

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setModalError("");
        }}
        title="登记 GitHub 来源"
        description="登记后将自动打开来源详情抽屉，可直接触发解析与发布。"
        busy={busy}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setModalOpen(false)}>
              取消
            </Button>
            <Button variant="primary" type="submit" form="skill-source-form" loading={busy}>
              登记
            </Button>
          </>
        }
      >
        <form id="skill-source-form" onSubmit={(event) => void register(event)} className="flex flex-col gap-4">
          <Field label="GitHub 地址" htmlFor="skill-source-url" required hint="公开仓库或 tree 目录地址。">
            <Input
              id="skill-source-url"
              autoFocus
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              required
              placeholder="https://github.com/owner/repo"
            />
          </Field>
          <Field label="明确 ref（可选）" htmlFor="skill-source-ref" hint="分支名存在歧义时填写，例如 feature/foo。">
            <Input
              id="skill-source-ref"
              value={ref}
              onChange={(event) => setRef(event.target.value)}
            />
          </Field>
          <Field label="明确子目录（可选）" htmlFor="skill-source-path">
            <Input
              id="skill-source-path"
              value={subpath}
              onChange={(event) => setSubpath(event.target.value)}
              placeholder="skills"
            />
          </Field>
          {modalError && (
            <p role="alert" className="text-[13px] text-[var(--status-err)]">
              {modalError}
            </p>
          )}
        </form>
      </Modal>
    </section>
  );
}
