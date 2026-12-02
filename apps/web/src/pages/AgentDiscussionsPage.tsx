import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, FolderOpen, MessageSquare, MessagesSquare, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Play, Plus, Trash2 } from "lucide-react";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { AGENT_NAMES, type AgentKind, type CollaborationMode, type PermissionMode } from "../types/agents";
import { AgentRunPanel } from "../components/AgentRunPanel";
import { AgentTaskInspector } from "../components/AgentTaskInspector";
import { AgentTimeline, ApprovalCard } from "../components/AgentTimeline";
import { AgentTranscript } from "../components/AgentTranscript";
import { PublicHeader } from "../components/layout/PublicHeader";
import { Button, ConfirmDialog, Drawer, Field, Input, Modal, Select, Textarea, cn } from "../components/ui";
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

function buildDefaultPrompt(kind: AgentKind, role: string, isHost: boolean, chosen: AgentKind[], mode: CollaborationMode): string {
  const others = chosen.filter(item => item !== kind).map(item => `@${item}`);
  const rolePrefix = role ? `你的角色：${role}。` : "";
  if (!others.length) return `${rolePrefix}直接用自然语言回复并在当前项目目录中完成任务。`;
  const groupNote = "你们在一个共享工作群聊中协作，协作主线只保留各成员最终回复（不含过程），被 @ 时可以看到群聊记录。";
  if (mode === "direct") return `${rolePrefix}${groupNote}协作成员：${others.join("、")}。需要其他成员回答或接力时直接用 @成员名 点名（建议一次只 @ 一位成员）；若已可收尾直接给出结果。`;
  return isHost
    ? `${rolePrefix}${groupNote}协作成员：${others.join("、")}。你可以自己直接完成，需要其他成员回答或协作时直接用 @成员名 点名（建议一次只 @ 一位成员）。`
    : `${rolePrefix}${groupNote}协作成员：${others.join("、")}。请聚焦完成分配给你的部分；需要其他成员回答或转交时直接用 @成员名 点名，否则完成后自动回到主理人。`;
}

export function AgentDiscussionsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const state = useAgentDiscussions();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem("ach.projectsSidebar") !== "closed");
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(() => localStorage.getItem("ach.inspector") !== "closed");
  const [projectId, setProjectId] = useState(() => localStorage.getItem("ach.project") ?? "");
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [title, setTitle] = useState("");
  const [roles, setRoles] = useState<Record<AgentKind, string>>({ codex: "主理与整体实现", claude: "后端与架构", antigravity: "前端与交互", pi: "快速实现与核对" });
  const [prompts, setPrompts] = useState<Partial<Record<AgentKind, string>>>({});
  const [chosen, setChosen] = useState<AgentKind[]>(["codex", "pi"]);
  const [collaborationMode, setCollaborationMode] = useState<CollaborationMode>("direct");
  const [permissionMode, setPermissionMode] = useState<PermissionMode>("full_auto");
  const [input, setInput] = useState("");
  const [hostKind, setHostKind] = useState<AgentKind>("codex");
  const [activeView, setActiveView] = useState<ActiveView>("timeline");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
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

  useEffect(() => {
    if (chosen.length && !chosen.includes(hostKind)) setHostKind(chosen[0]);
  }, [chosen, hostKind]);

  const toggleSidebar = () => {
    setSidebarOpen(prev => {
      const next = !prev;
      localStorage.setItem("ach.projectsSidebar", next ? "open" : "closed");
      return next;
    });
  };

  const toggleInspector = () => {
    setInspectorOpen(prev => {
      const next = !prev;
      localStorage.setItem("ach.inspector", next ? "open" : "closed");
      return next;
    });
  };

  const openCreate = (id: string) => { setWorkspaceId(id); setPrompts({}); setCreateOpen(true); setMobileOpen(false); };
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

  const create = (event: FormEvent) => {
    event.preventDefault();
    attempt(state.create({
      workspaceId, title, hostKind, collaborationMode, permissionMode,
      participants: chosen.map(kind => ({
        kind, role: roles[kind],
        prompt: prompts[kind] ?? buildDefaultPrompt(kind, roles[kind], kind === hostKind, chosen, collaborationMode),
      })),
    }).then(() => { setCreateOpen(false); setTitle(""); setPrompts({}); setPermissionMode("full_auto"); setCollaborationMode("direct"); }));
  };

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

  const mentionMatch = /(?:^|\s)@([a-z]*)$/i.exec(input);
  const mentionCandidates = mentionMatch && detail ? detail.members.filter(item => item.kind.startsWith(mentionMatch[1].toLowerCase())) : [];
  const insertMention = (kind: AgentKind) => setInput(current => current.replace(/@([a-z]*)$/i, `@${kind} `));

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
    <div className="h-full flex flex-col">
      <div className="h-12 px-4 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] shrink-0">
        <h1 className="font-semibold text-[13px] tracking-tight">Agent 协作</h1>
        <Button size="sm" variant="ghost" onClick={() => { setWorkspaceOpen(true); setMobileOpen(false); }}><Plus size={14} />添加项目</Button>
      </div>
      <nav aria-label="项目列表" className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
        {!state.workspaces.length && <p className="p-3 text-xs leading-6 text-[var(--text-tertiary)]">选择本机项目文件夹，然后创建任务。</p>}
        {state.workspaces.map(item => {
          const itemTasks = state.topics.filter(task => task.workspaceId === item.id);
          return (
            <section key={item.id} aria-label={`项目 ${item.name}`} className="min-w-0">
              <div className={cn("group rounded-lg flex items-center gap-0.5 px-2 py-1.5 transition-colors", projectId === item.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--bg-subtle)]")}>
                <button className="flex-1 flex items-center gap-2 min-w-0 text-left text-[13px] font-medium cursor-pointer" onClick={() => {
                  setProjectId(item.id); localStorage.setItem("ach.project", item.id); if (topic?.workspaceId !== item.id) state.select("");
                }}><FolderOpen size={15} className="shrink-0 text-[var(--primary)]" /><span className="truncate">{item.name}</span></button>
                <Button size="sm" variant="ghost" aria-label={`为 ${item.name} 新建任务`} className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity" onClick={() => openCreate(item.id)}><Plus size={13} /></Button>
                <Button size="sm" variant="ghost" aria-label={`删除项目 ${item.name}`} className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity hover:text-[var(--status-err)]" onClick={() => setDeleteTarget({ type: "workspace", id: item.id, name: item.name, taskCount: itemTasks.length })}><Trash2 size={12} /></Button>
              </div>
              <div className="ml-3.5 mt-1 border-l border-[var(--border-subtle)] pl-2 space-y-0.5">
                {itemTasks.map(task => (
                  <div key={task.id} className={cn("group rounded-lg flex items-center gap-1 transition-colors",
                    state.selected === task.id ? "bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]")}>
                    <button aria-label={`任务 ${task.title}`} aria-current={state.selected === task.id ? "page" : undefined}
                      onClick={() => { state.select(task.id); setMobileOpen(false); }}
                      className="flex-1 min-w-0 text-left px-2.5 py-1.5 text-xs cursor-pointer flex items-center gap-2">
                      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", statusDot(task.status))} />
                      <span className="truncate flex-1">{task.title}</span>
                    </button>
                    <button type="button" aria-label={`删除任务 ${task.title}`} onClick={() => setDeleteTarget({ type: "task", id: task.id, title: task.title })}
                      className="shrink-0 p-1 mr-1 rounded text-[var(--text-tertiary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity hover:text-[var(--status-err)] cursor-pointer">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                {!itemTasks.length && <p className="px-2.5 py-1 text-[11px] text-[var(--text-tertiary)]">尚无任务</p>}
              </div>
            </section>
          );
        })}
      </nav>
    </div>
  );

  const inspectorNode = topic && detail ? (
    <AgentTaskInspector
      detail={detail}
      project={project}
      connected={state.connected}
      busy={state.busy}
      onAction={name => attempt(state.action(name))}
      onSelectAgent={kind => { selectView(kind); setInspectorDrawerOpen(false); }}
      onDownload={download}
    />
  ) : null;

  return (
    <div className="h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      <PublicHeader active="agent-discussions" user={user} onWorkspace={onWorkspace} />
      <div className="flex flex-1 min-h-0">
        <aside
          aria-label="项目与任务栏"
          className={cn(
            "hidden min-[769px]:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 overflow-hidden",
            sidebarOpen ? "w-[236px]" : "w-0 border-r-0",
          )}
        >
          {sidebarOpen && projects}
        </aside>
        <Drawer open={mobileOpen} onOpenChange={setMobileOpen} title="项目与任务" side="left" size="sm">{projects}</Drawer>

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          <header className="h-12 px-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Button size="sm" variant="ghost" aria-label="打开项目栏" className="min-[769px]:hidden" onClick={() => setMobileOpen(true)}><FolderOpen size={14} /></Button>
              <Button size="sm" variant="ghost" aria-label={sidebarOpen ? "收起项目栏" : "展开项目栏"} className="hidden min-[769px]:inline-flex" onClick={toggleSidebar}>
                {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </Button>
              {topic ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn("w-2 h-2 rounded-full shrink-0", statusDot(topic.status))} />
                  <h2 className="font-semibold text-[14px] truncate">{topic.title}</h2>
                </div>
              ) : (
                <span className="text-[13px] text-[var(--text-tertiary)] truncate">{project ? project.name : "选择项目与任务"}</span>
              )}
            </div>

            {topic && detail && (
              <div role="tablist" aria-label="协作视图" className="hidden sm:flex items-center gap-0.5 rounded-lg bg-[var(--bg-subtle)] p-0.5 overflow-x-auto max-w-[50%]">
                <button role="tab" aria-label="协作主线" aria-selected={activeView === "timeline"} onClick={() => selectView("timeline")}
                  className={cn("shrink-0 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors",
                    activeView === "timeline" ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]")}>
                  <MessagesSquare size={13} />协作主线
                </button>
                {detail.members.map(item => (
                  <button key={item.id} role="tab" aria-label={AGENT_NAMES[item.kind]} aria-selected={activeView === item.kind} onClick={() => selectView(item.kind)}
                    className={cn("shrink-0 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors",
                      activeView === item.kind ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]")}>
                    <span className={cn("w-1.5 h-1.5 rounded-full", statusDot(item.status))} />
                    {AGENT_NAMES[item.kind]}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {project && !topic && <Button size="sm" variant="primary" onClick={() => openCreate(project.id)}><Plus size={13} />新建任务</Button>}
              {topic && (topic.status === "waiting_continue" || (topic.status === "draft" && !!topic.goal)) && (
                <Button size="sm" variant="primary" loading={state.busy} onClick={() => attempt(state.action(topic.status === "waiting_continue" ? "continue" : "start"))}>
                  <Play size={12} />{topic.status === "waiting_continue" ? "继续" : "开始"}
                </Button>
              )}
              {topic && (
                <>
                  <Button size="sm" variant="ghost" aria-label={inspectorOpen ? "收起任务详情" : "展开任务详情"} className="hidden min-[1180px]:inline-flex relative" onClick={toggleInspector}>
                    {inspectorOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
                    {!inspectorOpen && approvals.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="打开任务详情" className="min-[1180px]:hidden relative" onClick={() => setInspectorDrawerOpen(true)}>
                    <PanelRightOpen size={15} />
                    {approvals.length > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />}
                  </Button>
                </>
              )}
            </div>
          </header>

          {topic && detail && (
            <div role="tablist" aria-label="移动端协作视图" className="sm:hidden px-3 py-1.5 flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
              <button role="tab" aria-selected={activeView === "timeline"} onClick={() => selectView("timeline")} className={cn("shrink-0 px-2.5 py-1 rounded-md text-xs cursor-pointer", activeView === "timeline" ? "bg-[var(--accent-soft)] text-[var(--primary)] font-medium" : "text-[var(--text-secondary)]")}>协作主线</button>
              {detail.members.map(item => (
                <button key={item.id} role="tab" aria-selected={activeView === item.kind} onClick={() => selectView(item.kind)} className={cn("shrink-0 px-2.5 py-1 rounded-md text-xs cursor-pointer flex items-center gap-1.5", activeView === item.kind ? "bg-[var(--accent-soft)] text-[var(--primary)] font-medium" : "text-[var(--text-secondary)]")}>
                  <span className={cn("w-1.5 h-1.5 rounded-full", statusDot(item.status))} />{AGENT_NAMES[item.kind]}
                </button>
              ))}
            </div>
          )}

          {state.error && <p role="alert" className="px-5 py-2 text-xs text-[var(--status-err)] bg-[var(--status-err)]/5 border-b border-[var(--border-subtle)]">{state.error}</p>}

          {topic && detail && approvals.length > 0 && (
            <div aria-label="待处理权限审批" className="shrink-0 max-h-[40vh] overflow-y-auto px-5 py-3 border-b border-amber-500/30 bg-[var(--bg-surface)]">
              <div className="max-w-[780px] mx-auto space-y-2.5">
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
              <div className="text-center max-w-sm">
                <MessageSquare className="mx-auto mb-4 text-[var(--primary)]" size={32} />
                <h2 className="text-lg font-semibold">{project ? "给 Agent 一个任务" : "从一个项目开始"}</h2>
                <p className="mt-2.5 text-[13px] leading-6 text-[var(--text-tertiary)]">
                  {project ? "选择左侧已有任务，或创建新任务，支持单 Agent 直接完成或多 Agent 通过 @ 接力协作。" : "添加本机项目文件夹，任务和 Agent 的原生执行记录会保留在项目下。"}
                </p>
                <Button className="mt-5" variant="primary" onClick={() => project ? openCreate(project.id) : setWorkspaceOpen(true)}>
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
                <div className="shrink-0 px-4 pb-4 pt-2 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)] to-transparent">
                  <form className="max-w-[780px] mx-auto relative" onSubmit={event => { event.preventDefault(); submitMessage(); }}>
                    {mentionCandidates.length > 0 && (
                      <div role="listbox" aria-label="成员 @ 补全" className="absolute bottom-full left-0 mb-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1 flex flex-wrap gap-1 z-10">
                        {mentionCandidates.map(item => (
                          <button key={item.id} type="button" onClick={() => insertMention(item.kind)} className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1.5">
                            <span className="font-mono text-[var(--primary)]">@{item.kind}</span>
                            <span className="text-[var(--text-tertiary)]">{AGENT_NAMES[item.kind]}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm focus-within:border-[var(--primary)]/60 transition-colors p-2 pl-3.5 flex items-end gap-2">
                      <Textarea
                        aria-label="补充要求"
                        value={input}
                        onChange={event => setInput(event.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={activeView === "timeline" ? `输入要求或 @成员（默认交给 ${AGENT_NAMES[topic.hostKind]}，⌘↵ 发送）…` : `给 ${AGENT_NAMES[activeView]} 发送消息（⌘↵ 发送）…`}
                        className="border-0 bg-transparent shadow-none focus:ring-0 p-1 min-h-[40px] max-h-[140px] resize-none flex-1 text-[13px]"
                      />
                      <Button size="sm" type="submit" variant="primary" aria-label="发送" disabled={!input.trim() || state.busy} className="rounded-xl shrink-0">
                        <ArrowUp size={15} />发送
                      </Button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </main>

        {topic && detail && (
          <aside
            aria-label="任务详情面板"
            className={cn(
              "hidden min-[1180px]:block shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 overflow-hidden",
              inspectorOpen ? "w-[296px]" : "w-0 border-l-0",
            )}
          >
            {inspectorOpen && inspectorNode}
          </aside>
        )}
        <Drawer open={inspectorDrawerOpen} onOpenChange={setInspectorDrawerOpen} title="任务详情" side="right" size="sm">{inspectorNode}</Drawer>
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

      <Modal open={createOpen} onOpenChange={setCreateOpen} title="新建任务" description="创建后直接在群聊主线中发布任务并 @成员 开始协作。">
        <form onSubmit={create} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <Field label="项目" htmlFor="discussion-workspace"><Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={state.workspaces.map(item => ({ value: item.id, label: item.name }))} /></Field>
          <Field label="任务名称" htmlFor="discussion-title"><Input id="discussion-title" value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：优化登录页交互" required maxLength={200} /></Field>
          <Field label="权限模式" htmlFor="discussion-permission-mode">
            <Select
              id="discussion-permission-mode"
              value={permissionMode}
              onValueChange={value => setPermissionMode(value as PermissionMode)}
              options={[
                { value: "full_auto", label: "全自动放行（默认，工作区与命令免审批）" },
                { value: "workspace_approval", label: "工作区审批（越界或关键操作需确认）" },
              ]}
            />
          </Field>
          {permissionMode === "workspace_approval" && chosen.includes("pi") && (
            <p className="text-xs text-[var(--text-tertiary)]">提示：Pi 原生不支持逐条工具审批，将按自主模式执行。</p>
          )}
          <fieldset className="space-y-2"><legend className="font-medium text-[13px] mb-2">参与 Agent（1–4 位）</legend>
            {state.agents.map(agent => {
              const selected = chosen.includes(agent.kind);
              const promptValue = prompts[agent.kind] ?? buildDefaultPrompt(agent.kind, roles[agent.kind], agent.kind === hostKind, chosen, collaborationMode);
              return <div key={agent.kind} className="rounded-md border border-[var(--border-subtle)] p-3 space-y-2">
                <label className="flex gap-2 items-center text-[13px]"><input type="checkbox" aria-label={`选择 ${agent.name}`} checked={selected} disabled={!agent.installed} onChange={event => setChosen(list => event.target.checked ? [...list, agent.kind] : list.filter(kind => kind !== agent.kind))} />{agent.name}<span className="ml-auto text-[11px] text-[var(--text-tertiary)]">{agent.installed ? "已安装" : "未找到"}</span></label>
                {selected && <>
                  <Input aria-label={`${agent.name} 职责`} value={roles[agent.kind]} onChange={event => setRoles(values => ({ ...values, [agent.kind]: event.target.value }))} placeholder="简短角色说明" />
                  <details className="text-xs">
                    <summary className="cursor-pointer text-[var(--text-tertiary)]">编辑 {agent.name} 协作提示词</summary>
                    <Textarea aria-label={`${agent.name} 协作提示词`} className="mt-2 min-h-[72px] text-xs" value={promptValue} onChange={event => setPrompts(values => ({ ...values, [agent.kind]: event.target.value }))} />
                  </details>
                </>}
              </div>;
            })}
          </fieldset>
          {chosen.length > 1 && (
            <details className="rounded-md border border-[var(--border-subtle)] px-3 py-2 text-xs">
              <summary className="cursor-pointer text-[var(--text-secondary)]">高级协作设置（默认群聊自由接力）</summary>
              <div className="mt-3 space-y-3">
                <Field label="协作模式" htmlFor="discussion-collab-mode"><Select id="discussion-collab-mode" value={collaborationMode} onValueChange={value => setCollaborationMode(value as CollaborationMode)} options={[{ value: "direct", label: "群聊自由接力（推荐，谁被 @ 谁执行）" }, { value: "leader", label: "队长协调（成员完成后自动回默认成员）" }]} /></Field>
                <Field label="默认接单成员" htmlFor="discussion-host"><Select id="discussion-host" value={hostKind} onValueChange={value => setHostKind(value as AgentKind)} options={chosen.map(kind => ({ value: kind, label: AGENT_NAMES[kind] }))} /></Field>
              </div>
            </details>
          )}
          {state.error && <p role="alert" className="text-xs text-[var(--status-err)]">{state.error}</p>}
          <Button type="submit" variant="primary" loading={state.busy} disabled={chosen.length < 1 || !chosen.includes(hostKind)}>创建任务</Button>
        </form>
      </Modal>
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
