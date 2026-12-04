import { useMemo, useState } from "react";
import { ChevronRight, Folder, FolderOpen, MessageSquarePlus, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { AGENT_NAMES, STATUS_NAMES, type AgentWorkspace, type Discussion } from "../types/agents";
import { AgentAvatar } from "./AgentBrandIcon";
import { Button, cn } from "./ui";

const COLLAPSED_KEY = "ach.collapsedProjects";

function readCollapsed(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

function compactPath(fullPath: string): string {
  const parts = fullPath.split("/").filter(Boolean);
  if (parts.length <= 2) return fullPath;
  return `…/${parts.slice(-2).join("/")}`;
}

function formatRelativeTime(iso: string): string {
  const diff = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toLocaleDateString([], { month: "numeric", day: "numeric" });
}

function StatusIndicator({ status }: { status: string }) {
  if (status === "running" || status === "starting") {
    return (
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--primary)] opacity-60" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--primary)]" />
      </span>
    );
  }
  const tone = status === "waiting_approval" || status === "waiting_continue"
    ? "bg-amber-500"
    : status === "failed"
      ? "bg-[var(--status-err)]"
      : status === "waiting_user" || status === "ready" || status === "completed"
        ? "bg-[var(--status-ok)]"
        : "bg-[var(--text-tertiary)]/40";
  return <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone)} />;
}

export interface AgentWorkspaceSidebarProps {
  workspaces: AgentWorkspace[];
  topics: Discussion[];
  projectId: string;
  selectedTaskId: string;
  onSelectProject: (id: string) => void;
  onSelectTask: (id: string) => void;
  onAddProject: () => void;
  onCreateTask: (workspaceId: string) => void;
  onDeleteProject: (workspace: AgentWorkspace, taskCount: number) => void;
  onDeleteTask: (task: Discussion) => void;
}

export function AgentWorkspaceSidebar({
  workspaces,
  topics,
  projectId,
  selectedTaskId,
  onSelectProject,
  onSelectTask,
  onAddProject,
  onCreateTask,
  onDeleteProject,
  onDeleteTask,
}: AgentWorkspaceSidebarProps) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(readCollapsed);

  const toggleProject = (id: string) => {
    setCollapsed(prev => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const normalizedQuery = query.trim().toLowerCase();
  const activeProject = workspaces.find(item => item.id === projectId) ?? workspaces[0];

  const grouped = useMemo(() => workspaces.map(workspace => {
    const allTasks = topics.filter(task => task.workspaceId === workspace.id);
    if (!normalizedQuery) return { workspace, tasks: allTasks, totalCount: allTasks.length, matched: true };
    const projectMatches = workspace.name.toLowerCase().includes(normalizedQuery);
    const matchedTasks = projectMatches
      ? allTasks
      : allTasks.filter(task => task.title.toLowerCase().includes(normalizedQuery));
    return { workspace, tasks: matchedTasks, totalCount: allTasks.length, matched: projectMatches || matchedTasks.length > 0 };
  }).filter(item => item.matched), [workspaces, topics, normalizedQuery]);

  return (
    <div className="h-full flex flex-col select-none">
      <div className="h-12 px-3.5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-6 w-6 rounded-lg bg-[var(--accent-soft)] text-[var(--primary)] grid place-items-center shrink-0">
            <Sparkles size={13} />
          </span>
          <h1 className="font-semibold text-[13px] tracking-tight truncate">Agent 协作</h1>
        </div>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs rounded-lg" onClick={onAddProject}>
          <Plus size={13} />添加项目
        </Button>
      </div>

      {workspaces.length > 0 && (
        <div className="px-3 pt-2.5 pb-1 shrink-0">
          <div className="relative flex items-center">
            <Search size={13} className="absolute left-2.5 text-[var(--text-tertiary)] pointer-events-none" />
            <input
              type="text"
              aria-label="筛选项目或任务"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="搜索项目或任务…"
              className="w-full h-8 pl-8 pr-7 rounded-xl bg-[var(--bg-subtle)]/75 border border-transparent focus:border-[var(--primary)]/40 focus:bg-[var(--bg-canvas)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none transition-all"
            />
            {query && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
                className="absolute right-2 p-0.5 rounded text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      <nav aria-label="项目列表" className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-2">
        {!workspaces.length && (
          <div className="mx-1 mt-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-4 text-center space-y-2.5">
            <FolderOpen size={20} className="mx-auto text-[var(--primary)]/80" />
            <p className="text-xs leading-5 text-[var(--text-tertiary)]">添加本机项目目录，即可在同一工作区内与多位 Agent 群聊协作。</p>
            <Button size="sm" variant="primary" className="w-full justify-center rounded-xl" onClick={onAddProject}>
              <Plus size={13} />添加第一个项目
            </Button>
          </div>
        )}

        {workspaces.length > 0 && grouped.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-[var(--text-tertiary)]">没有匹配「{query}」的项目或任务</p>
        )}

        {grouped.map(({ workspace, tasks, totalCount }) => {
          const isCurrentProject = projectId === workspace.id;
          const isCollapsed = !normalizedQuery && Boolean(collapsed[workspace.id]);
          return (
            <section key={workspace.id} aria-label={`项目 ${workspace.name}`} className="min-w-0 space-y-1">
              <div
                className={cn(
                  "group rounded-xl flex items-center gap-1 px-1.5 py-1.5 transition-all",
                  isCurrentProject
                    ? "bg-[var(--accent-soft)]/80 text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/80 hover:text-[var(--text-primary)]",
                )}
              >
                <button
                  type="button"
                  aria-label={isCollapsed ? `展开项目 ${workspace.name}` : `收起项目 ${workspace.name}`}
                  onClick={() => toggleProject(workspace.id)}
                  className="p-0.5 rounded-md text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <ChevronRight size={13} className={cn("transition-transform duration-150", !isCollapsed && "rotate-90")} />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProject(workspace.id)}
                  className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                >
                  {isCollapsed
                    ? <Folder size={14} className={cn("shrink-0", isCurrentProject ? "text-[var(--primary)]" : "text-[var(--text-tertiary)]")} />
                    : <FolderOpen size={14} className={cn("shrink-0", isCurrentProject ? "text-[var(--primary)]" : "text-[var(--text-tertiary)]")} />}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium truncate leading-tight">{workspace.name}</div>
                    {isCurrentProject && (
                      <div className="text-[10px] font-mono text-[var(--text-tertiary)] truncate leading-tight mt-0.5">
                        {compactPath(workspace.path)}
                      </div>
                    )}
                  </div>
                </button>

                <div className="relative flex items-center shrink-0">
                  <span className="text-[10px] tabular-nums text-[var(--text-tertiary)] px-1.5 transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                    {totalCount}
                  </span>
                  <div className="absolute right-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      title="新建任务"
                      aria-label={`为 ${workspace.name} 新建任务`}
                      onClick={() => onCreateTask(workspace.id)}
                      className="p-1 rounded-md text-[var(--text-tertiary)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      title="删除项目"
                      aria-label={`删除项目 ${workspace.name}`}
                      onClick={() => onDeleteProject(workspace, totalCount)}
                      className="p-1 rounded-md text-[var(--text-tertiary)] hover:text-[var(--status-err)] hover:bg-[var(--bg-surface)] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="relative pl-3 space-y-1 before:content-[''] before:absolute before:left-[13px] before:top-1 before:bottom-1.5 before:w-px before:bg-[var(--border-subtle)]">
                  {tasks.map(task => {
                    const active = selectedTaskId === task.id;
                    const isRunning = task.status === "running" || task.status === "starting";
                    const isDone = task.status === "completed";
                    const statusBadge = isRunning
                      ? "bg-[var(--accent-soft)] text-[var(--primary)]"
                      : isDone
                        ? "bg-[var(--status-ok-bg)] text-[var(--status-ok)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-tertiary)]";
                    return (
                      <div
                        key={task.id}
                        className={cn(
                          "group relative rounded-xl transition-all border",
                          active
                            ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] border-[var(--accent-border)]"
                            : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/75 hover:text-[var(--text-primary)]",
                        )}
                      >
                        {active && (
                          <span style={{ background: "var(--brand-gradient)" }} className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full" />
                        )}
                        <div className="flex items-start gap-1">
                          <button
                            type="button"
                            aria-label={`任务 ${task.title}`}
                            aria-current={active ? "page" : undefined}
                            onClick={() => onSelectTask(task.id)}
                            className="flex-1 min-w-0 text-left pl-3 pr-2 py-2 cursor-pointer space-y-1.5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <StatusIndicator status={task.status} />
                              <span className="truncate flex-1 text-[12.5px] font-medium leading-tight">{task.title}</span>
                              <span className="text-[10px] tabular-nums text-[var(--text-tertiary)] shrink-0 group-hover:opacity-0 transition-opacity">
                                {formatRelativeTime(task.updatedAt || task.createdAt)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pl-3.5">
                              <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--text-tertiary)] min-w-0">
                                <AgentAvatar kind={task.hostKind} size="xs" />
                                <span className="truncate">{AGENT_NAMES[task.hostKind]}</span>
                              </span>
                              <span className={cn("px-1.5 py-0.5 rounded-full text-[10px] font-medium leading-none shrink-0", statusBadge)}>
                                {STATUS_NAMES[task.status] ?? task.status}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            title="删除任务"
                            aria-label={`删除任务 ${task.title}`}
                            onClick={() => onDeleteTask(task)}
                            className="absolute right-1.5 top-1.5 inline-flex p-1 rounded-md text-[var(--text-tertiary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity hover:text-[var(--status-err)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {!tasks.length && (
                    <button
                      type="button"
                      onClick={() => onCreateTask(workspace.id)}
                      className="w-full text-left pl-3 py-1.5 rounded-lg text-[11px] text-[var(--text-tertiary)] hover:text-[var(--primary)] hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
                    >
                      + 新建第一个任务
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </nav>

      {activeProject && (
        <div className="p-2.5 border-t border-[var(--border-subtle)]/80 shrink-0">
          <button
            type="button"
            onClick={() => onCreateTask(activeProject.id)}
            style={{ background: "var(--brand-soft-gradient)" }}
            className="w-full flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border border-[var(--accent-border)] hover:brightness-105 text-xs font-semibold text-[var(--text-primary)] shadow-[var(--shadow-xs)] transition-all cursor-pointer"
          >
            <MessageSquarePlus size={13} className="text-[var(--primary)] shrink-0" />
            <span className="truncate">新建群聊 · {activeProject.name}</span>
          </button>
        </div>
      )}
    </div>
  );
}
