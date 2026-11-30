import { useEffect, useState, type FormEvent } from "react";
import { Bot, ChevronRight, FolderOpen, MessageSquare, Play, Plus, Square } from "lucide-react";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { AGENT_NAMES, STATUS_NAMES, type AgentKind } from "../types/agents";
import { AgentRunPanel } from "../components/AgentRunPanel";
import { AgentTranscript } from "../components/AgentTranscript";
import { PublicHeader } from "../components/layout/PublicHeader";
import { Badge, Button, Drawer, Field, Input, Modal, Select, Textarea, CopyButton, cn } from "../components/ui";
import type { SessionUser } from "../types";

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
  const [roles, setRoles] = useState<Record<AgentKind, string>>({ codex: "整体分析与协调", claude: "后端实现", antigravity: "前端实现", pi: "快速分析与评审" });
  const [chosen, setChosen] = useState<AgentKind[]>(["codex", "pi"]);
  const [input, setInput] = useState("");
  const [hostKind, setHostKind] = useState<AgentKind>("codex");
  const [activeAgent, setActiveAgent] = useState<AgentKind>("codex");
  const [mode, setMode] = useState("readonly");
  const { detail } = state;
  const topic = detail?.discussion;
  const ended = topic && ["completed", "cancelled"].includes(topic.status);
  const project = state.workspaces.find(item => item.id === projectId);
  const member = detail?.members.find(item => item.kind === activeAgent);
  const attempt = (work: Promise<unknown>) => { void work.catch(() => undefined); };
  useEffect(() => {
    if (topic) { setProjectId(topic.workspaceId); localStorage.setItem("ach.project", topic.workspaceId); }
  }, [topic?.workspaceId]);
  useEffect(() => {
    if (!topic) return;
    const previous = localStorage.getItem(`ach.agent.${topic.id}`) as AgentKind | null;
    setActiveAgent(detail!.members.some(item => item.kind === previous) ? previous! : topic.hostKind);
  }, [topic?.id]);
  useEffect(() => {
    if (state.workspaces.length && !state.workspaces.some(item => item.id === projectId)) setProjectId(state.workspaces[0].id);
  }, [state.workspaces, projectId]);
  const openCreate = (id: string) => { setWorkspaceId(id); setCreateOpen(true); setMobileOpen(false); };
  const selectAgent = (kind: AgentKind) => { setActiveAgent(kind); if (topic) localStorage.setItem(`ach.agent.${topic.id}`, kind); };
  const saveWorkspace = (event: FormEvent) => {
    event.preventDefault(); attempt(state.saveWorkspace(name, path).then(value => {
      setWorkspaceOpen(false); setName(""); setPath(""); setProjectId(value.id); localStorage.setItem("ach.project", value.id); state.select("");
    }));
  };
  const chooseFolder = () => attempt(state.chooseFolder().then(value => {
    if (!value) return; setPath(value); if (!name.trim()) setName(value.split("/").filter(Boolean).at(-1) ?? "项目");
  }));
  const create = (event: FormEvent) => {
    event.preventDefault(); attempt(state.create({ workspaceId, title, goal, background, hostKind, mode, participants: chosen.map(kind => ({ kind, role: roles[kind] })) })
      .then(() => { setCreateOpen(false); setTitle(""); setGoal(""); setBackground(""); }));
  };
  const download = () => {
    if (!topic?.result) return;
    const url = URL.createObjectURL(new Blob([`# ${topic.title}\n\n${topic.result}\n`], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "discussion-plan.md"; link.click(); URL.revokeObjectURL(url);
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
          <h2 className="text-lg font-semibold">{project ? "给 Agent 小组一个任务" : "从一个项目开始"}</h2><p className="mt-3 text-[13px] leading-6 text-[var(--text-tertiary)]">{project ? "选择已有任务，或创建新任务，由主持人组织成员分析与实施。" : "添加本机项目文件夹，任务和 Agent 的执行记录会保留在项目下。"}</p>
          <Button className="mt-5" variant="primary" onClick={() => project ? openCreate(project.id) : setWorkspaceOpen(true)}><Plus size={14} />{project ? "创建新任务" : "添加第一个项目"}</Button>
        </div></div> : <>
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] shrink-0 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-[17px] font-semibold break-words">{topic.title}</h2><div role="status" aria-label="任务状态"><Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>{STATUS_NAMES[topic.status] ?? topic.status}</Badge></div></div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {["draft", "paused", "failed", "interrupted"].includes(topic.status) && <Button size="sm" variant="primary" loading={state.busy} onClick={() => attempt(state.action("start"))}><Play size={13} />{topic.status === "draft" ? "开始任务" : topic.status === "paused" ? "继续任务" : "重试任务"}</Button>}
              {topic.status === "running" && <Button size="sm" disabled={state.busy} onClick={() => attempt(state.action("pause"))}>暂停任务</Button>}
              {!ended && topic.status !== "draft" && <Button size="sm" disabled={state.busy} onClick={() => attempt(state.action("cancel"))}><Square size={13} />结束任务</Button>}
              <span className="text-[var(--text-tertiary)]">主持人 {AGENT_NAMES[topic.hostKind]} · 第 {topic.stage} 轮 · {state.connected ? "实时同步" : "连接中"}</span>
            </div>
            <details className="text-[12px] max-h-[240px] overflow-y-auto"><summary className="cursor-pointer text-[var(--text-secondary)]">任务目标、分工与上下文</summary>
              <p className="mt-2 whitespace-pre-wrap">{topic.goal}</p>{topic.background && <p className="mt-2 whitespace-pre-wrap">{topic.background}</p>}
              <section aria-label="分工记录" className="mt-3 space-y-2">{detail.assignments.map(assignment => <p key={assignment.id}>第 {assignment.round} 轮 · {AGENT_NAMES[assignment.agent]}：{assignment.task} · {STATUS_NAMES[assignment.status] ?? assignment.status}</p>)}</section>
              <section aria-label="执行链路" className="mt-3 flex flex-wrap gap-2">{detail.runs.map(run => <Button key={run.id} size="sm" aria-label={`查看 ${AGENT_NAMES[run.kind]} 运行`} onClick={() => attempt(state.viewRun(run.id))}>#{run.sequence} {AGENT_NAMES[run.kind]} 上下文与变更</Button>)}</section>
            </details>
            {topic.error && <p role="alert" className="text-[13px] text-[var(--status-err)]">{topic.error}</p>}
            {topic.result && <section aria-label="最终方案" className="rounded-lg bg-[var(--accent-soft)] p-3 text-[13px]"><div className="flex justify-between gap-2"><strong>最终结果</strong><div className="flex gap-2"><CopyButton value={topic.result} label="复制结果" /><Button size="sm" onClick={download}>下载 Markdown</Button></div></div><p className="mt-2 max-h-[100px] overflow-y-auto whitespace-pre-wrap break-words">{topic.result}</p></section>}
          </div>
          <div role="tablist" aria-label="任务 Agent" className="px-4 pt-2 flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] shrink-0">
            {detail.members.map(item => <button key={item.id} role="tab" aria-label={AGENT_NAMES[item.kind]} aria-selected={activeAgent === item.kind} onClick={() => selectAgent(item.kind)} className={cn("shrink-0 px-3 py-2 border-b-2 cursor-pointer text-left", activeAgent === item.kind ? "border-[var(--primary)]" : "border-transparent text-[var(--text-secondary)]")}>
              <span className="flex items-center gap-2 text-[13px] font-medium"><Bot size={14} />{AGENT_NAMES[item.kind]}{item.kind === topic.hostKind && <span className="text-[10px] text-[var(--primary)]">主持人</span>}</span><span className="block mt-1 text-[10px] text-[var(--text-tertiary)]">{STATUS_NAMES[item.status] ?? item.status}</span>
            </button>)}
          </div>
          <AgentTranscript taskId={topic.id} kind={activeAgent} revision={state.recordRevision} />
          {!ended && <form className="shrink-0 p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2" onSubmit={event => { event.preventDefault(); attempt(state.send(input, activeAgent).then(() => setInput(""))); }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"><span>发送给 {AGENT_NAMES[activeAgent]}{member?.role && ` · ${member.role}`}</span><span className="text-[var(--text-tertiary)]">补充会交给此 Agent 处理</span></div>
            <Textarea aria-label="补充要求" value={input} onChange={event => setInput(event.target.value)} placeholder={`给 ${AGENT_NAMES[activeAgent]} 补充目标或要求…`} className="min-h-[64px] max-h-[160px]" />
            <div className="flex justify-end"><Button size="sm" type="submit" variant="primary" disabled={!input.trim() || state.busy}>发送补充</Button></div>
            {detail.messages.filter(message => message.sender === "user" && message.recipient === activeAgent).slice(-2).map(message => <p key={message.id} className="text-xs text-[var(--text-tertiary)] truncate">{STATUS_NAMES[message.inputStatus ?? "queued"]} · {message.text}</p>)}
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
    <Modal open={createOpen} onOpenChange={setCreateOpen} title="新建任务" description="选择主持人组织本机 Agent 小组。">
      <form onSubmit={create} className="space-y-4">
        <Field label="项目" htmlFor="discussion-workspace"><Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={state.workspaces.map(item => ({ value: item.id, label: item.name }))} /></Field>
        <Field label="任务名称" htmlFor="discussion-title"><Input id="discussion-title" value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} /></Field>
        <Field label="任务目标" htmlFor="discussion-goal"><Textarea id="discussion-goal" value={goal} onChange={event => setGoal(event.target.value)} required /></Field>
        <Field label="背景与约束" htmlFor="discussion-background"><Textarea id="discussion-background" value={background} onChange={event => setBackground(event.target.value)} /></Field>
        <Field label="任务类型" htmlFor="discussion-mode"><Select id="discussion-mode" value={mode} onValueChange={setMode} options={[{ value: "readonly", label: "讨论与方案（只读）" }, { value: "workspace_write", label: "分工实施（允许修改项目）" }]} /></Field>
        <Field label="主持人" htmlFor="discussion-host"><Select id="discussion-host" value={hostKind} onValueChange={value => setHostKind(value as AgentKind)} options={chosen.map(kind => ({ value: kind, label: AGENT_NAMES[kind] }))} /></Field>
        <fieldset className="space-y-2"><legend className="font-medium text-[13px] mb-2">参与 Agent（至少两位）</legend>
          {state.agents.map(agent => <div key={agent.kind} className="rounded-md border border-[var(--border-subtle)] p-3 space-y-2">
            <label className="flex gap-2 items-center text-[13px]"><input type="checkbox" aria-label={`选择 ${agent.name}`} checked={chosen.includes(agent.kind)} disabled={!agent.installed} onChange={event => setChosen(list => event.target.checked ? [...list, agent.kind] : list.filter(kind => kind !== agent.kind))} />{agent.name}<span className="ml-auto text-[11px] text-[var(--text-tertiary)]">{agent.installed ? "已安装" : "未找到"}</span></label>
            {chosen.includes(agent.kind) && <Input aria-label={`${agent.name} 职责`} value={roles[agent.kind]} onChange={event => setRoles(values => ({ ...values, [agent.kind]: event.target.value }))} />}
          </div>)}
        </fieldset>
        {state.error && <p role="alert" className="text-xs text-[var(--status-err)]">{state.error}</p>}
        <Button type="submit" variant="primary" loading={state.busy} disabled={chosen.length < 2 || !chosen.includes(hostKind)}>创建任务</Button>
      </form>
    </Modal>
    <AgentRunPanel detail={state.runDetail} close={state.closeRun} />
  </div>;
}
