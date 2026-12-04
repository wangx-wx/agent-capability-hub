import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, Check, FolderOpen, Loader2, MessageSquare, MessagesSquare, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Play, Plus, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { shareTimelineScreenshot } from "../lib/shareTimeline";
import { AGENT_NAMES, STATUS_NAMES, type AgentKind } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar, AgentBrandIcon, AgentBrandSprite } from "../components/AgentBrandIcon";
import { AgentCreateTaskModal } from "../components/AgentCreateTaskModal";
import { AgentRunPanel } from "../components/AgentRunPanel";
import { AgentTaskInspector } from "../components/AgentTaskInspector";
import { AgentTimeline, ApprovalCard } from "../components/AgentTimeline";
import { AgentTranscript } from "../components/AgentTranscript";
import { AgentWorkspaceSidebar } from "../components/AgentWorkspaceSidebar";
import { PublicHeader } from "../components/layout/PublicHeader";
import { Button, ConfirmDialog, Drawer, Field, Input, Modal, cn } from "../components/ui";
import type { SessionUser } from "../types";

type ActiveView = "timeline" | AgentKind;
type DeleteTarget =
  | { type: "workspace"; id: string; name: string; taskCount: number }
  | { type: "task"; id: string; title: string };

const statusDot = (status: string) => {
  if (status === "running" || status === "starting") return "bg-[var(--primary)] animate-pulse";
  if (status === "waiting_approval" || status === "waiting_continue") return "bg-amber-500";
  if (status === "failed") return "bg-[var(--status-err)]";
  if (status === "ready" || status === "completed") return "bg-[var(--status-ok)]";
  return "bg-[var(--text-tertiary)]/40";
};

export function AgentDiscussionsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const state = useAgentDiscussions();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem("ach.projectsSidebar") !== "closed");
  const [inspectorOpen, setInspectorOpen] = useState(() => localStorage.getItem("ach.inspector") === "open");
  const [projectId, setProjectId] = useState(() => localStorage.getItem("ach.project") ?? "");
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [input, setInput] = useState("");
  const [activeView, setActiveView] = useState<ActiveView>("timeline");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [shareState, setShareState] = useState<"idle" | "capturing" | "done">("idle");
  const { detail } = state;
  const topic = detail?.discussion;
  const ended = topic && topic.status === "cancelled";
  const project = state.workspaces.find(item => item.id === (topic?.workspaceId ?? projectId));
  const approvals = detail?.approvals ?? [];
  const attempt = (work: Promise<unknown>) => { void work.catch(() => undefined); };

  useEffect(() => {
    if (topic) { setProjectId(topic.workspaceId); localStorage.setItem("ach.project", topic.workspaceId); }
  }, [topic?.workspaceId]);

  useEffect(() => {
    if (!topic || !detail) return;
    const saved = localStorage.getItem(`ach.view.${topic.id}`) as ActiveView | null;
    if (saved === "timeline" || detail.members.some(item => item.kind === saved)) setActiveView(saved!);
    else setActiveView("timeline");
  }, [topic?.id]);

  useEffect(() => {
    if (state.workspaces.length && !state.workspaces.some(item => item.id === projectId)) setProjectId(state.workspaces[0].id);
  }, [state.workspaces, projectId]);

  const toggleSidebar = () => {
    setSidebarOpen(prev => {
      const next = !prev;
      localStorage.setItem("ach.projectsSidebar", next ? "open" : "closed");
      return next;
    });
  };

  const setInspector = (next: boolean) => {
    setInspectorOpen(next);
    localStorage.setItem("ach.inspector", next ? "open" : "closed");
  };

  const toggleInspector = () => setInspector(!inspectorOpen);

  const openCreate = (id: string) => { setWorkspaceId(id); setCreateOpen(true); setMobileOpen(false); };
  const selectView = (view: ActiveView) => { setActiveView(view); if (topic) localStorage.setItem(`ach.view.${topic.id}`, view); };

  const saveWorkspace = (event: FormEvent) => {
    event.preventDefault();
    attempt(state.saveWorkspace(name, path).then(value => {
      setWorkspaceOpen(false); setName(""); setPath(""); setProjectId(value.id); localStorage.setItem("ach.project", value.id); state.select("");
    }));
  };

  const chooseFolder = () => attempt(state.chooseFolder().then(value => {
    if (!value) return; setPath(value); if (!name.trim()) setName(value.split("/").filter(Boolean).at(-1) ?? "项目");
  }));

  const submitMessage = () => {
    if (!input.trim() || state.busy) return;
    const recipient = activeView === "timeline" ? undefined : activeView;
    attempt(state.send(input, recipient).then(() => setInput("")));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); submitMessage(); }
  };

  const download = () => {
    if (!topic?.result) return;
    const url = URL.createObjectURL(new Blob([`# ${topic.title}\n\n${topic.result}\n`], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "discussion-plan.md"; link.click(); URL.revokeObjectURL(url);
  };

  const shareTimeline = async () => {
    if (!topic || !detail || shareState === "capturing") return;
    const sourceElement = document.querySelector<HTMLElement>('[data-ach-timeline-content="true"]');
    if (!sourceElement) {
      toast.error("请先切回协作主线再分享截图");
      return;
    }
    setShareState("capturing");
    try {
      const outcome = await shareTimelineScreenshot({
        sourceElement,
        title: topic.title,
        projectName: project?.name,
        memberKinds: detail.members.map(member => member.kind),
      });
      setShareState("done");
      toast.success(outcome === "copied" ? "已将协作主线截图复制到剪贴板" : "已下载协作主线截图（当前环境不支持直接写入剪贴板）");
      window.setTimeout(() => setShareState("idle"), 2000);
    } catch {
      setShareState("idle");
      toast.error("生成协作主线截图失败，请重试");
    }
  };

  const mentionMatch = /(?:^|\s)@([a-z]*)$/i.exec(input);
  const mentionCandidates = mentionMatch && detail ? detail.members.filter(item => item.kind.startsWith(mentionMatch[1].toLowerCase())) : [];
  const insertMention = (kind: AgentKind) => setInput(current => current.replace(/@([a-z]*)$/i, `@${kind} `));
  const appendQuickMention = (kind: AgentKind) => setInput(current => {
    const prefix = current && !current.endsWith(" ") ? " " : "";
    return `${current}${prefix}@${kind} `;
  });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const work = deleteTarget.type === "workspace"
      ? state.removeWorkspace(deleteTarget.id).then(() => {
        if (projectId === deleteTarget.id) { setProjectId(""); localStorage.removeItem("ach.project"); }
      })
      : state.removeDiscussion(deleteTarget.id).then(() => { localStorage.removeItem(`ach.view.${deleteTarget.id}`); });
    attempt(work.then(() => setDeleteTarget(null)));
  };

  const projects = (
    <AgentWorkspaceSidebar
      workspaces={state.workspaces}
      topics={state.topics}
      projectId={projectId}
      selectedTaskId={state.selected}
      onSelectProject={id => {
        setProjectId(id);
        localStorage.setItem("ach.project", id);
        if (topic?.workspaceId !== id) state.select("");
      }}
      onSelectTask={id => { state.select(id); setMobileOpen(false); }}
      onAddProject={() => { setWorkspaceOpen(true); setMobileOpen(false); }}
      onCreateTask={openCreate}
      onDeleteProject={(ws, taskCount) => setDeleteTarget({ type: "workspace", id: ws.id, name: ws.name, taskCount })}
      onDeleteTask={task => setDeleteTarget({ type: "task", id: task.id, title: task.title })}
    />
  );

  const inspectorNode = topic && detail ? (
    <AgentTaskInspector
      detail={detail}
      project={project}
      connected={state.connected}
      busy={state.busy}
      onAction={name => attempt(state.action(name))}
      onSelectAgent={kind => { selectView(kind); setInspector(false); }}
      onDownload={download}
    />
  ) : null;

  return (
    <div className="h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      <AgentBrandSprite />
      <PublicHeader compact active="agent-discussions" user={user} onWorkspace={onWorkspace} />
      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        <aside
          aria-label="项目与任务栏"
          className={cn(
            "hidden min-[769px]:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 overflow-hidden",
            sidebarOpen ? "w-[260px]" : "w-0 border-r-0",
          )}
        >
          {sidebarOpen && projects}
        </aside>
        <Drawer open={mobileOpen} onOpenChange={setMobileOpen} title="项目与任务" side="left" size="sm">{projects}</Drawer>

        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative ach-mission-stage">
          <header className="min-h-12 px-4 py-1.5 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl shrink-0 z-20">
            <div className="flex items-center gap-2 min-w-0">
              <Button size="sm" variant="ghost" aria-label="打开项目栏" className="min-[769px]:hidden" onClick={() => setMobileOpen(true)}><FolderOpen size={14} /></Button>
              <Button size="sm" variant="ghost" aria-label={sidebarOpen ? "收起项目栏" : "展开项目栏"} className="hidden min-[769px]:inline-flex" onClick={toggleSidebar}>
                {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </Button>
              {topic ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn("w-2 h-2 rounded-full shrink-0", statusDot(topic.status))} />
                  <h2 className="font-semibold text-[13.5px] tracking-tight truncate">{topic.title}</h2>
                  <span
                    role="status"
                    aria-label="任务状态"
                    className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0"
                  >
                    {STATUS_NAMES[topic.status] ?? topic.status}
                  </span>
                  {typeof topic.relayCount === "number" && (
                    <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-tertiary)] shrink-0">
                      接力 <strong className="text-[var(--primary)]">{topic.relayCount}/6</strong>
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[13px] text-[var(--text-tertiary)] truncate">{project ? project.name : "选择项目与任务"}</span>
              )}
            </div>

            {topic && detail && (
              <div role="tablist" aria-label="协作视图" className="hidden sm:flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-1 overflow-x-auto max-w-[60%]">
                <button
                  role="tab"
                  aria-label="协作主线"
                  aria-selected={activeView === "timeline"}
                  onClick={() => selectView("timeline")}
                  className={cn(
                    "shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-all",
                    activeView === "timeline"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60",
                  )}
                >
                  <MessagesSquare size={13} />协作主线
                </button>
                <span aria-hidden="true" className="w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0" />
                {detail.members.map(item => {
                  const selected = activeView === item.kind;
                  const theme = AGENT_VISUAL_THEMES[item.kind];
                  return (
                    <button
                      key={item.id}
                      role="tab"
                      aria-label={AGENT_NAMES[item.kind]}
                      aria-selected={selected}
                      onClick={() => selectView(item.kind)}
                      style={selected ? { borderColor: theme.borderVar } : undefined}
                      className={cn(
                        "shrink-0 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-all border",
                        selected
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]"
                          : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60",
                      )}
                    >
                      <AgentAvatar kind={item.kind} size="xs" />
                      <span>{AGENT_NAMES[item.kind]}</span>
                      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", statusDot(item.status))} />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {project && !topic && <Button size="sm" variant="primary" onClick={() => openCreate(project.id)}><Plus size={13} />新建任务</Button>}
              {topic && topic.status === "waiting_continue" && (
                <Button size="sm" variant="primary" loading={state.busy} onClick={() => attempt(state.action("continue"))}>
                  <Play size={12} />继续
                </Button>
              )}
              {topic && detail && activeView === "timeline" && detail.messages.length > 0 && (
                <button
                  type="button"
                  aria-label="分享协作主线截图"
                  disabled={shareState === "capturing"}
                  onClick={() => void shareTimeline()}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all cursor-pointer disabled:opacity-60",
                    shareState === "done"
                      ? "bg-[var(--status-ok-bg)] border-[var(--status-ok-border)] text-[var(--status-ok)]"
                      : "bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shadow-[var(--shadow-xs)]",
                  )}
                >
                  {shareState === "capturing"
                    ? <Loader2 size={13} className="animate-spin" />
                    : shareState === "done"
                      ? <Check size={13} />
                      : <Share2 size={13} />}
                  <span className="hidden sm:inline">{shareState === "capturing" ? "截图中…" : shareState === "done" ? "已复制" : "分享"}</span>
                </button>
              )}
              {topic && (
                <button
                  type="button"
                  aria-label={inspectorOpen ? "收起任务详情" : "展开任务详情"}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all cursor-pointer",
                    inspectorOpen
                      ? "bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--primary)]"
                      : "bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shadow-[var(--shadow-xs)]",
                  )}
                  onClick={toggleInspector}
                >
                  {inspectorOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                  <span className="hidden sm:inline">详情</span>
                  {!inspectorOpen && approvals.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  )}
                </button>
              )}
            </div>
          </header>

          {topic && detail && (
            <div role="tablist" aria-label="移动端协作视图" className="sm:hidden px-3 py-1.5 flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
              <button role="tab" aria-selected={activeView === "timeline"} onClick={() => selectView("timeline")} className={cn("shrink-0 px-2.5 py-1 rounded-lg text-xs cursor-pointer", activeView === "timeline" ? "bg-[var(--accent-soft)] text-[var(--primary)] font-medium" : "text-[var(--text-secondary)]")}>协作主线</button>
              {detail.members.map(item => (
                <button key={item.id} role="tab" aria-selected={activeView === item.kind} onClick={() => selectView(item.kind)} className={cn("shrink-0 px-2 py-1 rounded-lg text-xs cursor-pointer flex items-center gap-1.5", activeView === item.kind ? "bg-[var(--accent-soft)] text-[var(--primary)] font-medium" : "text-[var(--text-secondary)]")}>
                  <AgentBrandIcon kind={item.kind} size={12} />
                  <span>{AGENT_NAMES[item.kind]}</span>
                  <span className={cn("w-1.5 h-1.5 rounded-full", statusDot(item.status))} />
                </button>
              ))}
            </div>
          )}

          {state.error && <p role="alert" className="px-5 py-2 text-xs text-[var(--status-err)] bg-[var(--status-err)]/5 border-b border-[var(--border-subtle)]">{state.error}</p>}

          {topic && detail && approvals.length > 0 && (
            <div aria-label="待处理权限审批" className="shrink-0 max-h-[40vh] overflow-y-auto px-5 py-3 border-b border-amber-500/30 bg-[var(--bg-glass)] backdrop-blur-md z-10">
              <div className="max-w-[860px] mx-auto space-y-2.5">
                {approvals.map(approval => (
                  <ApprovalCard
                    key={approval.id}
                    approval={approval}
                    busy={state.busy}
                    onResolve={(id, decision, optionId) => attempt(state.resolveApproval(id, decision, optionId))}
                  />
                ))}
              </div>
            </div>
          )}

          {!topic || !detail ? (
            <div className="flex-1 grid place-items-center p-6">
              <div className="text-center max-w-sm rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/85 backdrop-blur-md p-7 shadow-[var(--shadow-sm)]">
                <div style={{ background: "var(--brand-gradient)" }} className="mx-auto mb-4 w-11 h-11 rounded-xl grid place-items-center text-white shadow-[var(--primary-shadow)]">
                  <MessageSquare size={20} />
                </div>
                <h2 className="text-base font-semibold">{project ? "给 Agent 小队一个任务" : "从一个本机项目开始"}</h2>
                <p className="mt-2 text-[12.5px] leading-6 text-[var(--text-tertiary)]">
                  {project ? "选择左侧已有任务，或创建新任务，支持单 Agent 独立执行或多 Agent 通过 @ 接力协作。" : "添加本机项目文件夹，任务和 Agent 的原生执行记录会保留在项目下。"}
                </p>
                <Button className="mt-5 rounded-xl" variant="primary" onClick={() => project ? openCreate(project.id) : setWorkspaceOpen(true)}>
                  <Plus size={14} />{project ? "创建新任务" : "添加第一个项目"}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {activeView === "timeline"
                ? <AgentTimeline detail={detail} busy={state.busy} onContinue={() => attempt(state.action("continue"))} onSelectAgent={kind => selectView(kind as AgentKind)} />
                : <AgentTranscript taskId={topic.id} kind={activeView} revision={state.recordRevision} />}

              {!ended && (
                <div className="shrink-0 px-4 pb-4 pt-2 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/95 to-transparent">
                  <form className="max-w-[860px] mx-auto relative" onSubmit={event => { event.preventDefault(); submitMessage(); }}>
                    {mentionCandidates.length > 0 && (
                      <div role="listbox" aria-label="成员 @ 补全" className="absolute bottom-full left-0 mb-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)] p-1.5 flex flex-wrap gap-1 z-20">
                        {mentionCandidates.map(item => (
                          <button key={item.id} type="button" onClick={() => insertMention(item.kind)} className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1.5">
                            <AgentAvatar kind={item.kind} size="xs" />
                            <span className="font-mono font-medium" style={{ color: AGENT_VISUAL_THEMES[item.kind].colorVar }}>@{item.kind}</span>
                            <span className="text-[var(--text-tertiary)]">{AGENT_NAMES[item.kind]}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] focus-within:border-[var(--primary)]/60 transition-all overflow-hidden">
                      <div className="px-3 py-1.5 border-b border-[var(--border-subtle)]/80 bg-[var(--bg-subtle)]/35 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-[var(--text-tertiary)]">快捷点名：</span>
                          {detail.members.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => appendQuickMention(item.kind)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                            >
                              <AgentBrandIcon kind={item.kind} size={11} />
                              <span>@{item.kind}</span>
                            </button>
                          ))}
                        </div>
                        <span className="hidden sm:inline text-[11px] text-[var(--text-tertiary)] shrink-0">⌘ ↵ 发送</span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-end gap-2.5">
                        <textarea
                          rows={1}
                          aria-label="补充要求"
                          value={input}
                          onChange={event => setInput(event.target.value)}
                          onKeyDown={handleKeyDown}
                          placeholder={activeView === "timeline" ? `输入要求或 @成员（默认交给 ${AGENT_NAMES[topic.hostKind]}，⌘↵ 发送）…` : `给 ${AGENT_NAMES[activeView]} 发送消息（⌘↵ 发送）…`}
                          className="w-full min-h-[36px] max-h-[132px] py-1.5 bg-transparent border-0 outline-none focus:ring-0 focus-visible:shadow-none resize-none flex-1 text-[13.5px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
                        />
                        <Button size="sm" type="submit" variant="primary" aria-label="发送" disabled={!input.trim() || state.busy} className="h-[34px] px-3.5 rounded-[10px] shrink-0">
                          <ArrowUp size={14} />发送
                        </Button>
                      </div>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          {topic && detail && (
            <>
              {inspectorOpen && (
                <div
                  aria-hidden="true"
                  onClick={() => setInspector(false)}
                  className="absolute inset-0 bg-[var(--bg-backdrop)]/45 backdrop-blur-[1px] z-20 transition-opacity"
                />
              )}
              <aside
                aria-label="任务详情面板"
                aria-hidden={!inspectorOpen}
                className={cn(
                  "absolute top-0 right-0 bottom-0 w-[340px] max-w-[92vw] border-l border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-2xl shadow-[var(--shadow-lg)] z-30 flex flex-col transition-transform duration-200 ease-out",
                  inspectorOpen ? "translate-x-0" : "translate-x-full pointer-events-none",
                )}
              >
                <div className="h-12 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
                  <span className="text-[13px] font-semibold tracking-tight">任务详情与编排配置</span>
                  <Button size="sm" variant="ghost" aria-label="关闭任务详情" onClick={() => setInspector(false)}>
                    <X size={15} />
                  </Button>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  {inspectorOpen && inspectorNode}
                </div>
              </aside>
            </>
          )}
        </main>
      </div>

      <Modal open={workspaceOpen} onOpenChange={setWorkspaceOpen} title="添加项目" description="选择这台机器上的项目文件夹。">
        <form onSubmit={saveWorkspace} className="space-y-4">
          <Field label="项目名称" htmlFor="agent-project-name"><Input id="agent-project-name" value={name} onChange={event => setName(event.target.value)} required /></Field>
          <Field label="项目目录" htmlFor="agent-project-path"><Input id="agent-project-path" value={path} onChange={event => setPath(event.target.value)} placeholder="/Users/you/workspace/project" required /></Field>
          <Button onClick={chooseFolder} disabled={state.busy}><FolderOpen size={14} />选择文件夹</Button>
          {state.error && <p role="alert" className="text-xs text-[var(--status-err)]">{state.error}</p>}
          <div className="flex justify-end"><Button type="submit" variant="primary" loading={state.busy}>保存项目</Button></div>
        </form>
      </Modal>

      <AgentCreateTaskModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialWorkspaceId={workspaceId}
        workspaces={state.workspaces}
        agents={state.agents}
        busy={state.busy}
        error={state.error}
        onSubmit={payload => state.create(payload)}
      />
      <AgentRunPanel detail={state.runDetail} close={state.closeRun} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={open => { if (!open) setDeleteTarget(null); }}
        title={deleteTarget?.type === "workspace" ? "删除项目" : "删除任务"}
        description={deleteTarget?.type === "workspace" ? "仅从平台移除该项目登记，不会删除本机磁盘上的文件夹。" : "仅删除平台中的任务记录，不会影响本机代码文件。"}
        entity={deleteTarget?.type === "workspace" ? deleteTarget.name : deleteTarget?.title}
        consequences={deleteTarget?.type === "workspace"
          ? [deleteTarget.taskCount > 0 ? `将同时中止并删除该项目下的 ${deleteTarget.taskCount} 条任务记录` : "该项目下暂无任务记录", "本机项目文件夹与代码不会被删除"]
          : ["如任务正在运行，将先中止关联 Agent 进程", "本机代码与 CLI 原生会话文件不会被删除"]}
        confirmLabel={deleteTarget?.type === "workspace" ? "确认删除项目" : "确认删除任务"}
        busy={state.busy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
