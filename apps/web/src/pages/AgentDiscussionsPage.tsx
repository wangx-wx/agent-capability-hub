import { useEffect, useState, type FormEvent } from "react";
import { Bot, ChevronRight, FolderOpen, MessageSquare, MessagesSquare, Play, Plus, ShieldAlert, Square } from "lucide-react";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { AGENT_NAMES, STATUS_NAMES, type AgentKind, type CollaborationMode } from "../types/agents";
import { AgentRunPanel } from "../components/AgentRunPanel";
import { AgentTimeline } from "../components/AgentTimeline";
import { AgentTranscript } from "../components/AgentTranscript";
import { PublicHeader } from "../components/layout/PublicHeader";
import { Badge, Button, Drawer, Field, Input, Modal, Select, Textarea, CopyButton, cn } from "../components/ui";
import type { SessionUser } from "../types";

type ActiveView = "timeline" | AgentKind;

function buildDefaultPrompt(kind: AgentKind, role: string, isHost: boolean, chosen: AgentKind[], mode: CollaborationMode): string {
  const others = chosen.filter(item => item !== kind).map(item => `@${item}`);
  const rolePrefix = role ? `你的角色：${role}。` : "";
  if (!others.length) return `${rolePrefix}直接用自然语言回复并在当前项目目录中完成任务。`;
  if (mode === "direct") return `${rolePrefix}协作成员：${others.join("、")}。如需交接请用 @成员名 说明（建议一次只 @ 一位成员）；若已可收尾直接给出结果。`;
  return isHost
    ? `${rolePrefix}协作成员：${others.join("、")}。你可以自己直接完成，也可以用 @成员名 邀请成员协作（建议一次只 @ 一位成员）。`
    : `${rolePrefix}协作成员：${others.join("、")}。请聚焦完成分配给你的部分；如需转交请用 @成员名，否则完成后自动回到主理人。`;
}

export function AgentDiscussionsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const state = useAgentDiscussions();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [projectId, setProjectId] = useState(() => localStorage.getItem("ach.project") ?? "");
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [background, setBackground] = useState("");
  const [roles, setRoles] = useState<Record<AgentKind, string>>({ codex: "主理与整体实现", claude: "后端与架构", antigravity: "前端与交互", pi: "快速实现与核对" });
  const [prompts, setPrompts] = useState<Partial<Record<AgentKind, string>>>({});
  const [chosen, setChosen] = useState<AgentKind[]>(["codex", "pi"]);
  const [collaborationMode, setCollaborationMode] = useState<CollaborationMode>("leader");
  const [input, setInput] = useState("");
  const [hostKind, setHostKind] = useState<AgentKind>("codex");
  const [activeView, setActiveView] = useState<ActiveView>("timeline");
  const { detail } = state;
  const topic = detail?.discussion;
  const ended = topic && topic.status === "cancelled";
  const project = state.workspaces.find(item => item.id === projectId);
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
      workspaceId,
      title,
      goal,
      background,
      hostKind,
      collaborationMode,
      participants: chosen.map(kind => ({
        kind,
        role: roles[kind],
        prompt: prompts[kind] ?? buildDefaultPrompt(kind, roles[kind], kind === hostKind, chosen, collaborationMode),
      })),
    }).then(() => { setCreateOpen(false); setTitle(""); setGoal(""); setBackground(""); setPrompts({}); }));
  };

  const download = () => {
    if (!topic?.result) return;
    const url = URL.createObjectURL(new Blob([`# ${topic.title}\n\n${topic.result}\n`], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "discussion-plan.md"; link.click(); URL.revokeObjectURL(url);
  };

  const mentionMatch = /(?:^|\s)@([a-z]*)$/i.exec(input);
  const mentionCandidates = mentionMatch && detail
    ? detail.members.filter(item => item.kind.startsWith(mentionMatch[1].toLowerCase()))
    : [];

  const insertMention = (kind: AgentKind) => {
    setInput(current => current.replace(/@([a-z]*)$/i, `@${kind} `));
  };

  const projects = <div className="h-full flex flex-col">
    <div className="flex items-center justify-between gap-2 p-4 border-b border-[var(--border-subtle)]">
      <h2 className="font-semibold text-sm">项目</h2><Button size="sm" onClick={() => { setWorkspaceOpen(true); setMobileOpen(false); }}><Plus size={14} />添加项目</Button>
    </div>
    <nav aria-label="项目列表" className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
      {!state.workspaces.length && <p className="p-3 text-[13px] leading-6 text-[var(--text-tertiary)]">选择本机项目文件夹，然后创建任务。</p>}
      {state.workspaces.map(item => <section key={item.id} aria-label={`项目 ${item.name}`} className="min-w-0">
        <div className={cn("rounded-lg flex items-center gap-1 p-2", projectId === item.id && "bg-[var(--accent-soft)]")}>
          <button className="flex-1 flex items-center gap-2 min-w-0 text-left text-[13px] font-medium cursor-pointer" onClick={() => {
            setProjectId(item.id); localStorage.setItem("ach.project", item.id); if (topic?.workspaceId !== item.id) state.select("");
          }}><FolderOpen size={16} className="shrink-0 text-[var(--primary)]" /><span className="truncate">{item.name}</span></button>
          <Button size="sm" variant="ghost" aria-label={`为 ${item.name} 新建任务`} onClick={() => openCreate(item.id)}><Plus size={14} /></Button>
        </div>
        <div className="ml-4 mt-1 border-l border-[var(--border-subtle)] pl-2 space-y-1">
          {state.topics.filter(task => task.workspaceId === item.id).map(task => <button key={task.id} aria-label={`任务 ${task.title}`} aria-current={state.selected === task.id ? "page" : undefined}
            onClick={() => { state.select(task.id); setMobileOpen(false); }} className={cn("w-full text-left rounded-lg p-2 text-[12px] cursor-pointer", state.selected === task.id ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]")}>
            <span className="block truncate">{task.title}</span><span className="block mt-1 text-[11px] text-[var(--text-tertiary)]">{STATUS_NAMES[task.status] ?? task.status}</span>
          </button>)}
          {!state.topics.some(task => task.workspaceId === item.id) && <p className="p-2 text-[11px] text-[var(--text-tertiary)]">尚无任务</p>}
        </div>
      </section>)}
    </nav>
  </div>;

  return <div className="h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
    <PublicHeader active="agent-discussions" user={user} onWorkspace={onWorkspace} />
    <div className="flex flex-1 min-h-0">
      <aside className="hidden min-[769px]:block w-[260px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">{projects}</aside>
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen} title="项目与任务" side="left" size="sm">{projects}</Drawer>
      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0">
          <div className="flex items-center gap-3 min-w-0"><Button size="sm" className="min-[769px]:hidden" onClick={() => setMobileOpen(true)}><FolderOpen size={14} />项目</Button>
            <h1 className="font-semibold text-[15px]">Agent 协作</h1>{project && <span className="text-[12px] text-[var(--text-tertiary)] flex items-center gap-2 min-w-0"><ChevronRight size={13} /><span className="truncate">{project.name}</span></span>}</div>
          {project && <Button size="sm" variant="primary" onClick={() => openCreate(project.id)}><Plus size={14} />新建任务</Button>}
        </div>
        {state.error && <p role="alert" className="px-5 py-2 text-[13px] text-[var(--status-err)]">{state.error}</p>}
        {!topic || !detail ? <div className="flex-1 grid place-items-center p-6"><div className="text-center max-w-sm"><MessageSquare className="mx-auto mb-4 text-[var(--primary)]" size={32} />
          <h2 className="text-lg font-semibold">{project ? "给 Agent 一个任务" : "从一个项目开始"}</h2><p className="mt-3 text-[13px] leading-6 text-[var(--text-tertiary)]">{project ? "选择已有任务，或创建新任务，支持单 Agent 直接完成或多 Agent 通过 @ 接力协作。" : "添加本机项目文件夹，任务和 Agent 的原生执行记录会保留在项目下。"}</p>
          <Button className="mt-5" variant="primary" onClick={() => project ? openCreate(project.id) : setWorkspaceOpen(true)}><Plus size={14} />{project ? "创建新任务" : "添加第一个项目"}</Button>
        </div></div> : <>
          <div className="px-5 py-3 border-b border-[var(--border-subtle)] shrink-0 space-y-2.5">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h2 className="text-[16px] font-semibold break-words">{topic.title}</h2>
              <div className="flex items-center gap-2" role="status" aria-label="任务状态">
                {approvals.length > 0 && <Badge tone="warn"><ShieldAlert size={12} className="inline mr-1" />待审批 {approvals.length}</Badge>}
                <Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>{STATUS_NAMES[topic.status] ?? topic.status}</Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {["draft", "paused", "failed", "interrupted"].includes(topic.status) && <Button size="sm" variant="primary" loading={state.busy} onClick={() => attempt(state.action("start"))}><Play size={13} />{topic.status === "draft" ? "开始任务" : topic.status === "paused" ? "继续任务" : "重试任务"}</Button>}
              {topic.status === "waiting_continue" && <Button size="sm" variant="primary" loading={state.busy} onClick={() => attempt(state.action("continue"))}><Play size={13} />继续下一轮</Button>}
              {topic.status === "running" && <Button size="sm" disabled={state.busy} onClick={() => attempt(state.action("pause"))}>暂停任务</Button>}
              {!ended && topic.status !== "draft" && <Button size="sm" disabled={state.busy} onClick={() => attempt(state.action("cancel"))}><Square size={13} />结束任务</Button>}
              <span className="text-[var(--text-tertiary)]">主理人 {AGENT_NAMES[topic.hostKind]} · {topic.collaborationMode === "direct" ? "自由接力" : "队长协调"} · {state.connected ? "实时同步" : "连接中"}</span>
              {topic.result && <span className="ml-auto flex items-center gap-2"><CopyButton value={topic.result} label="复制最新结果" /><Button size="sm" variant="ghost" onClick={download}>导出 Markdown</Button></span>}
            </div>
            <details className="text-[12px]"><summary className="cursor-pointer text-[var(--text-secondary)]">任务目标与成员提示词</summary>
              <p className="mt-2 whitespace-pre-wrap">{topic.goal}</p>{topic.background && <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{topic.background}</p>}
              <div className="mt-2 space-y-1 text-[var(--text-tertiary)]">
                {detail.members.map(item => <p key={item.id}>@{item.kind}（{item.role || "成员"}）{item.prompt ? `：${item.prompt}` : ""}</p>)}
              </div>
            </details>
            {topic.error && <p role="alert" className="text-[13px] text-[var(--status-err)]">{topic.error}</p>}
          </div>

          <div role="tablist" aria-label="协作视图" className="px-4 pt-2 flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] shrink-0">
            <button role="tab" aria-label="协作主线" aria-selected={activeView === "timeline"} onClick={() => selectView("timeline")} className={cn("shrink-0 px-3 py-2 border-b-2 cursor-pointer text-left", activeView === "timeline" ? "border-[var(--primary)]" : "border-transparent text-[var(--text-secondary)]")}>
              <span className="flex items-center gap-2 text-[13px] font-medium"><MessagesSquare size={14} />协作主线</span>
              <span className="block mt-1 text-[10px] text-[var(--text-tertiary)]">{detail.messages.length} 条结果</span>
            </button>
            {detail.members.map(item => <button key={item.id} role="tab" aria-label={AGENT_NAMES[item.kind]} aria-selected={activeView === item.kind} onClick={() => selectView(item.kind)} className={cn("shrink-0 px-3 py-2 border-b-2 cursor-pointer text-left", activeView === item.kind ? "border-[var(--primary)]" : "border-transparent text-[var(--text-secondary)]")}>
              <span className="flex items-center gap-2 text-[13px] font-medium"><Bot size={14} />{AGENT_NAMES[item.kind]}{item.kind === topic.hostKind && <span className="text-[10px] text-[var(--primary)]">主理</span>}</span>
              <span className="block mt-1 text-[10px] text-[var(--text-tertiary)]">{STATUS_NAMES[item.status] ?? item.status}</span>
            </button>)}
          </div>

          {activeView === "timeline"
            ? <AgentTimeline detail={detail} busy={state.busy} onContinue={() => attempt(state.action("continue"))} onResolveApproval={(id, decision) => attempt(state.resolveApproval(id, decision))} onSelectAgent={kind => selectView(kind as AgentKind)} />
            : <AgentTranscript taskId={topic.id} kind={activeView} revision={state.recordRevision} approvals={approvals.filter(item => item.kind === activeView)} busy={state.busy} onResolveApproval={(id, decision) => attempt(state.resolveApproval(id, decision))} />}

          {!ended && <form className="shrink-0 p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2 relative" onSubmit={event => {
            event.preventDefault();
            const recipient = activeView === "timeline" ? undefined : activeView;
            attempt(state.send(input, recipient).then(() => setInput("")));
          }}>
            {mentionCandidates.length > 0 && (
              <div role="listbox" aria-label="成员 @ 补全" className="absolute bottom-full left-4 mb-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1 flex flex-wrap gap-1 z-10">
                {mentionCandidates.map(item => (
                  <button key={item.id} type="button" onClick={() => insertMention(item.kind)} className="px-2.5 py-1 rounded-md text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1.5">
                    <span className="font-mono text-[var(--primary)]">@{item.kind}</span>
                    <span className="text-[var(--text-tertiary)]">{AGENT_NAMES[item.kind]}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>{activeView === "timeline" ? `发送消息（输入 @ 可指定成员，默认交给 ${AGENT_NAMES[topic.hostKind]}）` : `发送给 ${AGENT_NAMES[activeView]}`}</span>
              <span className="text-[var(--text-tertiary)]">当前工作区内完整权限，工作区外需审批</span>
            </div>
            <Textarea aria-label="补充要求" value={input} onChange={event => setInput(event.target.value)} placeholder={activeView === "timeline" ? "输入要求，或用 @pi / @codex 指定某位成员继续…" : `给 ${AGENT_NAMES[activeView]} 发送消息…`} className="min-h-[60px] max-h-[160px]" />
            <div className="flex justify-end"><Button size="sm" type="submit" variant="primary" disabled={!input.trim() || state.busy}>发送</Button></div>
          </form>}
        </>}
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

    <Modal open={createOpen} onOpenChange={setCreateOpen} title="新建任务" description="选择 1–4 位本机 Agent，工作区内默认拥有完整权限。">
      <form onSubmit={create} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <Field label="项目" htmlFor="discussion-workspace"><Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={state.workspaces.map(item => ({ value: item.id, label: item.name }))} /></Field>
        <Field label="任务名称" htmlFor="discussion-title"><Input id="discussion-title" value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} /></Field>
        <Field label="任务目标" htmlFor="discussion-goal"><Textarea id="discussion-goal" value={goal} onChange={event => setGoal(event.target.value)} required /></Field>
        <Field label="背景与约束（可选）" htmlFor="discussion-background"><Textarea id="discussion-background" value={background} onChange={event => setBackground(event.target.value)} /></Field>
        {chosen.length > 1 && <>
          <Field label="协作模式" htmlFor="discussion-collab-mode"><Select id="discussion-collab-mode" value={collaborationMode} onValueChange={value => setCollaborationMode(value as CollaborationMode)} options={[{ value: "leader", label: "队长协调（成员完成后自动回主理人）" }, { value: "direct", label: "自由接力（谁被 @ 谁执行，不绕回主理人）" }]} /></Field>
          <Field label="主理人" htmlFor="discussion-host"><Select id="discussion-host" value={hostKind} onValueChange={value => setHostKind(value as AgentKind)} options={chosen.map(kind => ({ value: kind, label: AGENT_NAMES[kind] }))} /></Field>
        </>}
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
        {state.error && <p role="alert" className="text-xs text-[var(--status-err)]">{state.error}</p>}
        <Button type="submit" variant="primary" loading={state.busy} disabled={chosen.length < 1 || !chosen.includes(hostKind)}>创建任务</Button>
      </form>
    </Modal>
    <AgentRunPanel detail={state.runDetail} close={state.closeRun} />
  </div>;
}
