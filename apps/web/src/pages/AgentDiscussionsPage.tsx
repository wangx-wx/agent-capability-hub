import { useState, type FormEvent } from "react";
import { Bot, FolderOpen, MessageSquare, Play, Plus, Square } from "lucide-react";
import { useAgentDiscussions } from "../hooks/useAgentDiscussions";
import { AGENT_NAMES, STAGE_NAMES, STATUS_NAMES, type AgentKind } from "../types/agents";
import { PageHeader } from "../components/layout/PageHeader";
import { Badge, Button, Field, Input, Modal, Select, Textarea, CopyButton, cn } from "../components/ui";

const panel = "rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]";
export function AgentDiscussionsPage() {
  const state = useAgentDiscussions();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [background, setBackground] = useState("");
  const [roles, setRoles] = useState<Record<AgentKind, string>>({ codex: "技术设计", claude: "业务流程", antigravity: "独立审查", pi: "补充与验证" });
  const [chosen, setChosen] = useState<AgentKind[]>(["codex", "pi"]);
  const [input, setInput] = useState("");
  const { detail } = state;
  const topic = detail?.discussion;
  const ended = topic && ["completed", "cancelled"].includes(topic.status);
  const workspace = state.workspaces.find((item) => item.id === topic?.workspaceId);
  const outcome = (heading: RegExp) => topic?.result?.split(/^#{1,3}\s+/m).find((section) => heading.test(section))?.split("\n").slice(1).join("\n").trim();
  const attempt = (work: Promise<unknown>) => { void work.catch(() => undefined); };
  const openCreate = () => { setWorkspaceId(state.workspaces[0]?.id ?? ""); setCreateOpen(true); };
  const saveWorkspace = (event: FormEvent) => {
    event.preventDefault(); attempt(state.saveWorkspace(name, path).then(() => { setWorkspaceOpen(false); setName(""); setPath(""); }));
  };
  const create = (event: FormEvent) => {
    event.preventDefault(); attempt(state.create({ workspaceId, title, goal, background, participants: chosen.map((kind) => ({ kind, role: roles[kind] })) })
      .then(() => { setCreateOpen(false); setTitle(""); setGoal(""); setBackground(""); }));
  };
  const download = () => {
    if (!topic?.result) return;
    const url = URL.createObjectURL(new Blob([`# ${topic.title}\n\n${topic.result}\n`], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "discussion-plan.md"; link.click(); URL.revokeObjectURL(url);
  };
  return <>
    <PageHeader title="Agent 协作" description="选择本机工作区，让 Coding Agent 相互审阅、修订并形成方案。" actions={<>
      <Button onClick={() => setWorkspaceOpen(true)}><FolderOpen size={15} />登记工作区</Button>
      <Button variant="primary" disabled={!state.workspaces.length} onClick={openCreate}><Plus size={15} />新建讨论</Button>
    </>} />
    {state.error && <div role="alert" className="mb-4 rounded-md border border-[var(--status-err)] p-3 text-[13px] text-[var(--status-err)]">{state.error}</div>}
    <div className="grid grid-cols-1 xl:grid-cols-[230px_minmax(0,1fr)] gap-5">
      <aside className={cn(panel, "p-3 self-start")} aria-label="讨论列表">
        <h2 className="font-semibold text-[13px] mb-3">讨论记录 <span className="text-[var(--text-tertiary)]">{state.topics.length}</span></h2>
        {!state.topics.length && <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">先登记工作区，再创建一个讨论话题。</p>}
        <div className="flex flex-col gap-1">{state.topics.map((item) => <button key={item.id} onClick={() => state.select(item.id)}
          className={cn("text-left rounded-md p-2.5 cursor-pointer text-[13px] min-w-0", state.selected === item.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--bg-subtle)]")}>
          <span className="block font-medium break-words">{item.title}</span><span className="block mt-1 text-[12px] text-[var(--text-tertiary)]">{STATUS_NAMES[item.status] ?? item.status}</span>
        </button>)}</div>
      </aside>
      <main className="min-w-0 space-y-4">
        {!topic ? <div className={cn(panel, "p-10 text-center text-[var(--text-secondary)]")}><MessageSquare className="mx-auto mb-3" size={28} />选择或创建一个话题，开始协作讨论。</div> : <>
          <section className={cn(panel, "p-5")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><h2 className="text-[18px] font-semibold break-words">{topic.title}</h2>
                <p className="mt-1 text-[12px] text-[var(--text-tertiary)] break-all">{workspace?.name} · {workspace?.path}</p></div>
              <div role="status" aria-label="讨论状态"><Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>{STATUS_NAMES[topic.status] ?? topic.status}</Badge></div>
            </div>
            <p className="mt-4 text-[14px] whitespace-pre-wrap break-words">{topic.goal}</p>
            {topic.background && <details className="mt-3 text-[13px]"><summary className="cursor-pointer text-[var(--text-secondary)]">背景与约束</summary><p className="mt-2 whitespace-pre-wrap break-words">{topic.background}</p></details>}
            <div className="flex flex-wrap gap-2 items-center mt-4">
              {["draft", "paused", "failed", "interrupted"].includes(topic.status) && <Button variant="primary" loading={state.busy} onClick={() => attempt(state.action("start"))}><Play size={14} />{topic.status === "draft" ? "开始讨论" : topic.status === "paused" ? "继续讨论" : "重试讨论"}</Button>}
              {topic.status === "running" && <Button disabled={state.busy} onClick={() => attempt(state.action("pause"))}>暂停讨论</Button>}
              {!ended && topic.status !== "draft" && <Button disabled={state.busy} onClick={() => attempt(state.action("cancel"))}><Square size={14} />结束讨论</Button>}
              <span className="text-[12px] text-[var(--text-secondary)]">{STAGE_NAMES[topic.stage]} · {state.connected ? "实时同步" : "连接中"}</span>
            </div>
            {topic.error && <p role="alert" className="mt-3 text-[13px] whitespace-pre-wrap break-words text-[var(--status-err)]">{topic.error}</p>}
          </section>
          <section aria-label="参与 Agent" className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
            {detail.members.map((member) => <div className={cn(panel, "p-4 min-w-0")} key={member.id}>
              <div className="flex gap-2 items-center font-semibold text-[14px]"><Bot size={17} className="text-[var(--primary)]" />{AGENT_NAMES[member.kind]}</div>
              <p className="text-[12px] mt-2 break-words text-[var(--text-secondary)]">{member.role}</p>
              <p className="text-[12px] mt-2 text-[var(--text-tertiary)]">{STATUS_NAMES[member.status] ?? member.status}</p>
              {member.error && <p className="text-[12px] mt-2 break-words text-[var(--status-err)]">{member.error}</p>}
            </div>)}
          </section>
          <section className={cn(panel, "p-4")} aria-label="共享讨论区">
            <h2 className="font-semibold text-[14px] mb-3">共享讨论区</h2>
            <div className="max-h-[640px] overflow-y-auto space-y-3 pr-1">
              {!detail.messages.length && <p className="py-6 text-center text-[13px] text-[var(--text-tertiary)]">开始后，参与者会依次完成提案、审阅和修订。</p>}
              {detail.messages.map((message, index) => <article key={message.id} id={`message-${message.id}`} aria-label={`${AGENT_NAMES[message.sender]} 发言 ${index + 1}`}
                className="rounded-md border border-[var(--border-subtle)] p-4 min-w-0">
                <div className="flex flex-wrap gap-2 items-center text-[12px]"><strong>{AGENT_NAMES[message.sender]}</strong><span className="text-[var(--text-tertiary)]">{message.sender === "user" ? "补充要求" : STAGE_NAMES[message.stage]}</span></div>
                <div className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-relaxed">{message.text}</div>
                {message.replyTo.length > 0 && <details className="mt-2 text-[12px] text-[var(--text-secondary)]"><summary className="cursor-pointer">本轮参考 {message.replyTo.length} 条发言</summary>
                  <div className="flex flex-wrap gap-2 mt-2">{message.replyTo.map((id) => { const referenced = detail.messages.find((item) => item.id === id); return <a key={id} href={`#message-${id}`} onClick={(event) => { event.preventDefault(); document.getElementById(`message-${id}`)?.scrollIntoView({ block: "nearest" }); }} className="text-[var(--primary)]">{AGENT_NAMES[referenced?.sender ?? "user"]} · {referenced ? STAGE_NAMES[referenced.stage] : "发言"}</a>; })}</div>
                </details>}
              </article>)}
              {detail.members.filter((member) => member.text).map((member) => <div key={member.id} className="rounded-md bg-[var(--bg-subtle)] p-4 text-[13px] whitespace-pre-wrap break-words"><strong>{AGENT_NAMES[member.kind]} 正在回答</strong><p className="mt-2">{member.text}</p></div>)}
            </div>
            {!ended && <form className="mt-4 border-t border-[var(--border-subtle)] pt-4 space-y-2" onSubmit={(event) => { event.preventDefault(); attempt(state.send(input).then(() => setInput(""))); }}>
              <Textarea aria-label="补充要求" value={input} onChange={(event) => setInput(event.target.value)} placeholder="补充目标、约束或需要解释的问题…" className="min-h-[80px]" />
              <div className="flex flex-wrap gap-2 justify-between items-center"><span className="text-[12px] text-[var(--text-tertiary)]">补充要求在下一回合生效。</span><Button type="submit" disabled={!input.trim() || state.busy}>发送补充</Button></div>
            </form>}
          </section>
          <section className={cn(panel, "p-5")} aria-label="共识与分歧">
            <h2 className="font-semibold text-[14px] mb-3">共识与分歧</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] leading-relaxed">
              <div><h3 className="font-medium mb-2">共识</h3><p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{outcome(/^共识/) ?? "汇总者尚未列出单独的共识，请结合完整方案核对。"}</p></div>
              <div><h3 className="font-medium mb-2">分歧与待决定事项</h3><p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{outcome(/^(分歧|待决定)/) ?? "尚未形成单独的未决事项记录。讨论结束后请审阅方案中的假设和风险。"}</p></div>
            </div>
          </section>
          <section className={cn(panel, "p-5")} aria-label="最终方案">
            <div className="flex flex-wrap gap-2 items-center justify-between"><h2 className="font-semibold text-[15px]">最终方案</h2>{topic.result && <div className="flex gap-2"><CopyButton value={topic.result} label="复制方案" /><Button size="sm" onClick={download}>下载 Markdown</Button></div>}</div>
            <div className="mt-3 text-[13px] leading-relaxed whitespace-pre-wrap break-words">{topic.result ?? "讨论完成后，汇总者会在这里整理设计、风险、实施计划和未决分歧。"}</div>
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
    <Modal open={createOpen} onOpenChange={setCreateOpen} title="新建讨论" description="各参与者使用独立会话，在同一个工作区讨论。">
      <form onSubmit={create} className="space-y-4">
        <Field label="工作区" htmlFor="discussion-workspace"><Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={state.workspaces.map((item) => ({ value: item.id, label: item.name }))} /></Field>
        <Field label="话题名称" htmlFor="discussion-title"><Input id="discussion-title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} /></Field>
        <Field label="讨论目标" htmlFor="discussion-goal"><Textarea id="discussion-goal" value={goal} onChange={(event) => setGoal(event.target.value)} required /></Field>
        <Field label="背景与约束" htmlFor="discussion-background"><Textarea id="discussion-background" value={background} onChange={(event) => setBackground(event.target.value)} /></Field>
        <fieldset className="space-y-2"><legend className="font-medium text-[13px] mb-2">参与 Agent（至少两位）</legend>
          {state.agents.map((agent) => <div key={agent.kind} className="rounded-md border border-[var(--border-subtle)] p-3 space-y-2">
            <label className="flex gap-2 items-center text-[13px]"><input type="checkbox" aria-label={`选择 ${agent.name}`} checked={chosen.includes(agent.kind)} disabled={!agent.installed}
              onChange={(event) => setChosen((list) => event.target.checked ? [...list, agent.kind] : list.filter((kind) => kind !== agent.kind))} />{agent.name}<span className="ml-auto text-[11px] text-[var(--text-tertiary)]">{agent.installed ? "已安装" : "未找到"}</span></label>
            {chosen.includes(agent.kind) && <Input aria-label={`${agent.name} 职责`} value={roles[agent.kind]} onChange={(event) => setRoles((values) => ({ ...values, [agent.kind]: event.target.value }))} />}
          </div>)}
        </fieldset>
        <p className="text-[12px] text-[var(--text-tertiary)]">第一位参与者负责最终汇总。账号登录与可用性在启动时检查。</p>
        <Button type="submit" variant="primary" loading={state.busy} disabled={chosen.length < 2}>创建话题</Button>
      </form>
    </Modal>
  </>;
}
