import { useState, type FormEvent } from "react";
import { Bot, FolderOpen, MessageSquare, Play, Plus, Square } from "lucide-react";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { AGENT_NAMES, STATUS_NAMES, type AgentKind } from "../types/agents";
import { AgentRunPanel } from "../components/AgentRunPanel";
import { PageHeader } from "../components/layout/PageHeader";
import { Badge, Button, Field, Input, Modal, Select, Textarea, CopyButton, cn } from "../components/ui";
import type { SessionUser } from "../types";
import { PublicHeader } from "../components/layout/PublicHeader";

const panel = "rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]";
export function AgentDiscussionsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const state = useAgentDiscussions();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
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
  const [mode, setMode] = useState("readonly");
  const [recipient, setRecipient] = useState("");
  const { detail } = state;
  const topic = detail?.discussion;
  const ended = topic && ["completed", "cancelled"].includes(topic.status);
  const workspace = state.workspaces.find((item) => item.id === topic?.workspaceId);
  const attempt = (work: Promise<unknown>) => { void work.catch(() => undefined); };
  const openCreate = () => { setWorkspaceId(state.workspaces[0]?.id ?? ""); setCreateOpen(true); };
  const saveWorkspace = (event: FormEvent) => {
    event.preventDefault(); attempt(state.saveWorkspace(name, path).then(() => { setWorkspaceOpen(false); setName(""); setPath(""); }));
  };
  const create = (event: FormEvent) => {
    event.preventDefault(); attempt(state.create({ workspaceId, title, goal, background, hostKind, mode, participants: chosen.map((kind) => ({ kind, role: roles[kind] })) })
      .then(() => { setCreateOpen(false); setTitle(""); setGoal(""); setBackground(""); }));
  };
  const download = () => {
    if (!topic?.result) return;
    const url = URL.createObjectURL(new Blob([`# ${topic.title}\n\n${topic.result}\n`], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "discussion-plan.md"; link.click(); URL.revokeObjectURL(url);
  };
  return <>
    <PublicHeader active="agent-discussions" user={user} onWorkspace={onWorkspace} />
    <PageHeader title="Agent 协作" description="由主持人组织成员讨论、分工实施，并查看上下文和执行过程。" actions={<>
      <Button onClick={() => setWorkspaceOpen(true)}><FolderOpen size={15} />登记工作区</Button>
      <Button variant="primary" disabled={!state.workspaces.length} onClick={openCreate}><Plus size={15} />新建任务</Button>
    </>} />
    {state.error && <div role="alert" className="mb-4 rounded-md border border-[var(--status-err)] p-3 text-[13px] text-[var(--status-err)]">{state.error}</div>}
    <div className="grid grid-cols-1 xl:grid-cols-[230px_minmax(0,1fr)] gap-5">
      <aside className={cn(panel, "p-3 self-start")} aria-label="讨论列表">
        <h2 className="font-semibold text-[13px] mb-3">任务记录 <span className="text-[var(--text-tertiary)]">{state.topics.length}</span></h2>
        {!state.topics.length && <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">先登记工作区，再创建任务。</p>}
        <div className="flex flex-col gap-1">{state.topics.map((item) => <button key={item.id} onClick={() => state.select(item.id)}
          className={cn("text-left rounded-md p-2.5 cursor-pointer text-[13px] min-w-0", state.selected === item.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--bg-subtle)]")}>
          <span className="block font-medium break-words">{item.title}</span><span className="block mt-1 text-[12px] text-[var(--text-tertiary)]">{STATUS_NAMES[item.status] ?? item.status}</span>
        </button>)}</div>
      </aside>
      <main className="min-w-0 space-y-4">
        {!topic ? <div className={cn(panel, "p-10 text-center text-[var(--text-secondary)]")}><MessageSquare className="mx-auto mb-3" size={28} />选择或创建任务，由主持人安排成员工作。</div> : <>
          <section className={cn(panel, "p-5")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><h2 className="text-[18px] font-semibold break-words">{topic.title}</h2>
                <p className="mt-1 text-[12px] text-[var(--text-tertiary)] break-all">{workspace?.name} · {workspace?.path}</p></div>
              <div role="status" aria-label="任务状态"><Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>{STATUS_NAMES[topic.status] ?? topic.status}</Badge></div>
            </div>
            <p className="mt-4 text-[14px] whitespace-pre-wrap break-words">{topic.goal}</p>
            {topic.background && <details className="mt-3 text-[13px]"><summary className="cursor-pointer text-[var(--text-secondary)]">背景与约束</summary><p className="mt-2 whitespace-pre-wrap break-words">{topic.background}</p></details>}
            <div className="flex flex-wrap gap-2 items-center mt-4">
              {["draft", "paused", "failed", "interrupted"].includes(topic.status) && <Button variant="primary" loading={state.busy} onClick={() => attempt(state.action("start"))}><Play size={14} />{topic.status === "draft" ? "开始任务" : topic.status === "paused" ? "继续任务" : "重试任务"}</Button>}
              {topic.status === "running" && <Button disabled={state.busy} onClick={() => attempt(state.action("pause"))}>暂停任务</Button>}
              {!ended && topic.status !== "draft" && <Button disabled={state.busy} onClick={() => attempt(state.action("cancel"))}><Square size={14} />结束任务</Button>}
              <span className="text-[12px] text-[var(--text-secondary)]">主持人 {AGENT_NAMES[topic.hostKind]} · 第 {topic.stage} 轮 · {topic.mode === "readonly" ? "讨论与方案" : "允许实施"} · {state.connected ? "实时同步" : "连接中"}</span>
            </div>
            {topic.error && <p role="alert" className="mt-3 text-[13px] whitespace-pre-wrap break-words text-[var(--status-err)]">{topic.error}</p>}
          </section>
          <section aria-label="参与 Agent" className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
            {detail.members.map((member) => <div className={cn(panel, "p-4 min-w-0")} key={member.id}>
              <div className="flex gap-2 items-center font-semibold text-[14px]"><Bot size={17} className="text-[var(--primary)]" />{AGENT_NAMES[member.kind]}{member.kind === topic.hostKind && <Badge tone="info">主持人</Badge>}</div>
              <p className="text-[12px] mt-2 break-words text-[var(--text-secondary)]">{member.role}</p>
              <p className="text-[12px] mt-2 text-[var(--text-tertiary)]">{STATUS_NAMES[member.status] ?? member.status}</p>
              {member.error && <p className="text-[12px] mt-2 break-words text-[var(--status-err)]">{member.error}</p>}
            </div>)}
          </section>
          <section className={cn(panel, "p-4 space-y-3")} aria-label="分工记录">
            <h2 className="font-semibold text-[14px]">分工记录</h2>
            {!detail.assignments.length && <p className="text-[13px] text-[var(--text-secondary)]">主持人尚未安排成员工作。</p>}
            {detail.assignments.map(assignment => <div key={assignment.id} className="text-[13px] rounded-md border border-[var(--border-subtle)] p-3">
              <p className="font-medium">第 {assignment.round} 轮 · {AGENT_NAMES[assignment.agent]} · {assignment.mode === "readonly" ? "评审与分析" : "实施"}</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{assignment.task}</p><span className="text-[12px] text-[var(--text-tertiary)]">{STATUS_NAMES[assignment.status] ?? assignment.status}</span>
            </div>)}
          </section>
          <section className={cn(panel, "p-4 space-y-3")} aria-label="执行链路">
            <h2 className="font-semibold text-[14px]">执行链路</h2>
            {!detail.runs.length && <p className="text-[13px] text-[var(--text-secondary)]">开始后可查看每次运行的上下文与工具记录。</p>}
            {detail.runs.map(run => <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px] border-b border-[var(--border-subtle)] pb-2">
              <span>#{run.sequence} · {AGENT_NAMES[run.kind]} · {run.role === "host" ? "主持" : "成员"} · {STATUS_NAMES[run.status] ?? run.status}</span>
              <Button size="sm" aria-label={`查看 ${AGENT_NAMES[run.kind]} 运行`} onClick={() => attempt(state.viewRun(run.id))}>上下文与工具</Button>
            </div>)}
          </section>
          <section className={cn(panel, "p-4")} aria-label="共享讨论区">
            <h2 className="font-semibold text-[14px] mb-3">共享讨论区</h2>
            <div className="max-h-[640px] overflow-y-auto space-y-3 pr-1">
              {!detail.messages.length && <p className="py-6 text-center text-[13px] text-[var(--text-tertiary)]">开始后，主持人会安排成员工作并整理结果。</p>}
              {detail.messages.map((message, index) => <article key={message.id} id={`message-${message.id}`} aria-label={`${AGENT_NAMES[message.sender]} 发言 ${index + 1}`}
                className="rounded-md border border-[var(--border-subtle)] p-4 min-w-0">
                <div className="flex flex-wrap gap-2 items-center text-[12px]"><strong>{AGENT_NAMES[message.sender]}</strong><span className="text-[var(--text-tertiary)]">{message.sender === "user" ? `发给 ${AGENT_NAMES[message.recipient ?? topic.hostKind]} · ${STATUS_NAMES[message.inputStatus ?? "queued"]}` : message.sender === topic.hostKind ? "主持人决策" : "成员反馈"}</span></div>
                <div className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed">{message.text}</div>
                {message.replyTo.length > 0 && <details className="mt-2 text-[12px] text-[var(--text-secondary)]"><summary className="cursor-pointer">本轮参考 {message.replyTo.length} 条发言</summary>
                  <div className="flex flex-wrap gap-2 mt-2">{message.replyTo.map((id) => { const referenced = detail.messages.find((item) => item.id === id); return <a key={id} href={`#message-${id}`} onClick={(event) => { event.preventDefault(); document.getElementById(`message-${id}`)?.scrollIntoView({ block: "nearest" }); }} className="text-[var(--primary)]">{AGENT_NAMES[referenced?.sender ?? "user"]} · 发言</a>; })}</div>
                </details>}
              </article>)}
              {detail.members.filter((member) => member.text).map((member) => <div key={member.id} className="rounded-md bg-[var(--bg-subtle)] p-4 text-[13px] whitespace-pre-wrap break-words"><strong>{AGENT_NAMES[member.kind]} 正在回答</strong><p className="mt-2">{member.text}</p></div>)}
            </div>
            {!ended && <form className="mt-4 border-t border-[var(--border-subtle)] pt-4 space-y-2" onSubmit={(event) => { event.preventDefault(); attempt(state.send(input, recipient || topic.hostKind).then(() => setInput(""))); }}>
              <Field label="补充接收者" htmlFor="input-recipient"><Select id="input-recipient" value={recipient || topic.hostKind} onValueChange={setRecipient} options={detail.members.map(member => ({ value: member.kind, label: AGENT_NAMES[member.kind] }))} /></Field>
              <Textarea aria-label="补充要求" value={input} onChange={(event) => setInput(event.target.value)} placeholder="补充目标、约束或需要解释的问题…" className="min-h-[80px]" />
              <div className="flex flex-wrap gap-2 justify-between items-center"><span className="text-[12px] text-[var(--text-tertiary)]">发送给指定成员，处理状态显示在记录中。</span><Button type="submit" disabled={!input.trim() || state.busy}>发送补充</Button></div>
            </form>}
          </section>
          <section className={cn(panel, "p-5")} aria-label="最终方案">
            <div className="flex flex-wrap gap-2 items-center justify-between"><h2 className="font-semibold text-[15px]">最终方案</h2>{topic.result && <div className="flex gap-2"><CopyButton value={topic.result} label="复制方案" /><Button size="sm" onClick={download}>下载 Markdown</Button></div>}</div>
            <div className="mt-3 text-[13px] leading-relaxed whitespace-pre-wrap break-words">{topic.result ?? "主持人完成讨论或验收后，会在这里汇报结果。"}</div>
          </section>
        </>}
      </main>
    </div>
    <Modal open={workspaceOpen} onOpenChange={setWorkspaceOpen} title="登记工作区" description="使用平台所在机器上已存在的项目目录。">
      <form onSubmit={saveWorkspace} className="space-y-4">
        <Field label="工作区名称" htmlFor="agent-workspace-name"><Input id="agent-workspace-name" value={name} onChange={(event) => setName(event.target.value)} required /></Field>
        <Field label="本机目录" htmlFor="agent-workspace-path"><Input id="agent-workspace-path" value={path} onChange={(event) => setPath(event.target.value)} placeholder="/Users/you/workspace/project" required /></Field>
        <Button type="submit" variant="primary" loading={state.busy}>保存工作区</Button>
      </form>
    </Modal>
    <Modal open={createOpen} onOpenChange={setCreateOpen} title="新建任务" description="选择主持人组织本机 Agent 小组。">
      <form onSubmit={create} className="space-y-4">
        <Field label="工作区" htmlFor="discussion-workspace"><Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={state.workspaces.map((item) => ({ value: item.id, label: item.name }))} /></Field>
        <Field label="任务名称" htmlFor="discussion-title"><Input id="discussion-title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} /></Field>
        <Field label="任务目标" htmlFor="discussion-goal"><Textarea id="discussion-goal" value={goal} onChange={(event) => setGoal(event.target.value)} required /></Field>
        <Field label="背景与约束" htmlFor="discussion-background"><Textarea id="discussion-background" value={background} onChange={(event) => setBackground(event.target.value)} /></Field>
        <Field label="任务类型" htmlFor="discussion-mode"><Select id="discussion-mode" value={mode} onValueChange={setMode} options={[{ value: "readonly", label: "讨论与方案（只读）" }, { value: "workspace_write", label: "分工实施（允许修改工作区）" }]} /></Field>
        <Field label="主持人" htmlFor="discussion-host"><Select id="discussion-host" value={hostKind} onValueChange={value => setHostKind(value as AgentKind)} options={chosen.map(kind => ({ value: kind, label: AGENT_NAMES[kind] }))} /></Field>
        <fieldset className="space-y-2"><legend className="font-medium text-[13px] mb-2">参与 Agent（至少两位）</legend>
          {state.agents.map((agent) => <div key={agent.kind} className="rounded-md border border-[var(--border-subtle)] p-3 space-y-2">
            <label className="flex gap-2 items-center text-[13px]"><input type="checkbox" aria-label={`选择 ${agent.name}`} checked={chosen.includes(agent.kind)} disabled={!agent.installed}
              onChange={(event) => setChosen((list) => event.target.checked ? [...list, agent.kind] : list.filter((kind) => kind !== agent.kind))} />{agent.name}<span className="ml-auto text-[11px] text-[var(--text-tertiary)]">{agent.installed ? "已安装" : "未找到"}</span></label>
            {chosen.includes(agent.kind) && <Input aria-label={`${agent.name} 职责`} value={roles[agent.kind]} onChange={(event) => setRoles((values) => ({ ...values, [agent.kind]: event.target.value }))} />}
          </div>)}
        </fieldset>
        <p className="text-[12px] text-[var(--text-tertiary)]">主持人按需安排成员，账号登录与可用性在实际启动时检查。</p>
        <Button type="submit" variant="primary" loading={state.busy} disabled={chosen.length < 2 || !chosen.includes(hostKind)}>创建任务</Button>
      </form>
    </Modal>
    <AgentRunPanel detail={state.runDetail} close={state.closeRun} />
  </>;
}
