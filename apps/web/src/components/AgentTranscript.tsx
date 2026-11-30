import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowDown, Brain, MessageSquare, RefreshCw, Terminal } from "lucide-react";
import { useAgentTranscript } from "../hooks/useAgentTranscript";
import type { AgentKind, TranscriptEntry } from "../types/agents";
import { AGENT_NAMES } from "../types/agents";
import { Button, cn } from "./ui";

function RichText({ text }: { text: string }) {
  return <div className="text-[13px] leading-7 break-words [overflow-wrap:anywhere] [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-lg [&_h2]:text-base [&_h3]:font-semibold [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[var(--bg-subtle)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:font-mono [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-[var(--border-subtle)] [&_td]:px-3 [&_th]:border [&_th]:border-[var(--border-subtle)] [&_th]:px-3 [&_a]:text-[var(--primary)]">
    <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ children, ...props }) => <a {...props} target="_blank" rel="noreferrer">{children}</a> }}>{text}</Markdown>
  </div>;
}
function Message({ text }: { text: string }) {
  let action;
  try { action = JSON.parse(text.replace(/^```json\s*/, "").replace(/\s*```$/, "")); } catch { /* Ordinary native messages remain Markdown. */ }
  if (!action?.action || !["dispatch", "report", "finish", "ask_user"].includes(action.action)) return <RichText text={text} />;
  const readable = [action.plan ?? action.summary ?? action.result ?? action.question, ...(action.questions ?? []).map((value: string) => `待解决：${value}`), ...(action.uncertainties ?? []).map((value: string) => `不确定事项：${value}`)].filter(Boolean).join("\n\n");
  return <><RichText text={readable} />{action.assignments?.map((assignment: { agent: string; task: string }, index: number) => <p key={index} className="mt-2 text-[13px]">{AGENT_NAMES[assignment.agent]}：{assignment.task}</p>)}
    <details className="mt-2 text-xs text-[var(--text-tertiary)]"><summary className="cursor-pointer">原始回答</summary><pre className="mt-2 whitespace-pre-wrap break-words">{text}</pre></details></>;
}
function Entry({ entry }: { entry: TranscriptEntry }) {
  const code = "mt-2 rounded-lg bg-[var(--bg-subtle)] p-3 text-xs leading-6 font-mono whitespace-pre-wrap break-words [overflow-wrap:anywhere]";
  if (entry.type === "input") return <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"><summary className="cursor-pointer flex gap-2 items-center text-[12px] font-medium"><MessageSquare size={14} />收到的任务或补充</summary><pre className={code}>{entry.text}</pre></details>;
  if (entry.type === "thinking") return <details open className="border-l-2 border-[var(--accent-border)] pl-4"><summary className="cursor-pointer flex gap-2 items-center text-xs text-[var(--text-tertiary)]"><Brain size={14} />思考记录</summary><div className="text-[var(--text-secondary)]"><RichText text={entry.text} /></div></details>;
  if (entry.type === "tool_call") return <details open className="rounded-lg border border-[var(--border-subtle)] p-3"><summary className="cursor-pointer flex gap-2 items-center text-xs font-mono"><Terminal size={14} />{entry.tool ?? entry.text}<span className="text-[var(--text-tertiary)]">{entry.callId}</span></summary><pre className={code}>{typeof entry.input === "string" ? entry.input : JSON.stringify(entry.input, null, 2)}</pre></details>;
  if (entry.type === "tool_result" || entry.type === "activity") return <details open className="rounded-lg border border-[var(--border-subtle)] p-3"><summary className="cursor-pointer text-xs font-medium text-[var(--text-secondary)]">{entry.type === "tool_result" ? "执行结果" : "执行记录"}{entry.tool && ` · ${entry.tool}`}</summary><pre className={code}>{entry.text.split("\n").map((line, index) => <span key={index} className={cn("block", line.startsWith("+") && "text-[var(--status-ok)]", line.startsWith("-") && "text-[var(--status-err)]")}>{line || " "}</span>)}</pre></details>;
  return <div className={entry.type === "error" ? "text-[var(--status-err)]" : "text-[var(--text-primary)]"}><Message text={entry.text} /></div>;
}

export function AgentTranscript({ taskId, kind, revision }: { taskId: string; kind: AgentKind; revision: number }) {
  const state = useAgentTranscript(taskId, kind, revision);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [following, setFollowing] = useState(true);
  useEffect(() => { follow.current = true; setFollowing(true); }, [taskId, kind]);
  useEffect(() => { if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [state.page]);
  return <section aria-label="Agent 会话记录" className="flex flex-col flex-1 min-h-0 relative">
    <div className="px-5 py-2 border-b border-[var(--border-subtle)] flex flex-wrap gap-2 items-center justify-between text-xs text-[var(--text-tertiary)]">
      <span>{AGENT_NAMES[kind]} · {state.page?.sessions.some(session => session.source === "native") ? "原生会话记录" : "平台执行记录"}</span>
      <Button size="sm" variant="ghost" onClick={state.refresh}><RefreshCw size={13} />刷新记录</Button>
    </div>
    <div ref={scroll} onScroll={() => { const element = scroll.current; if (!element) return; const value = element.scrollHeight - element.scrollTop - element.clientHeight < 80; follow.current = value; setFollowing(value); }} className="flex-1 min-h-0 overflow-y-auto px-5 py-5">
      <div className="max-w-[960px] mx-auto space-y-5">
        {state.error && <p role="alert" className="text-[13px] text-[var(--status-err)]">{state.error}</p>}
        {state.page?.previousCursor && <Button size="sm" loading={state.loadingOlder} onClick={() => { follow.current = false; setFollowing(false); void state.older(); }}>加载更早记录</Button>}
        {!state.page?.entries.length && <div className="py-12 text-center text-[13px] text-[var(--text-tertiary)]"><Terminal size={28} className="mx-auto mb-3" />{state.page ? "此 Agent 尚无执行记录，收到分工后会在这里显示。" : "正在读取会话记录…"}</div>}
        {state.page?.entries.map(entry => <article key={entry.id} aria-label={`${entry.type} 记录`} className="min-w-0"><Entry entry={entry} />{entry.truncated && <p className="mt-2 text-xs text-[var(--text-tertiary)]">此记录内容已截断或跳过。</p>}</article>)}
        {state.page?.sessions.length ? <details className="text-xs text-[var(--text-tertiary)]"><summary className="cursor-pointer">会话来源</summary>{state.page.sessions.map(session => <div key={session.id} className="mt-2 break-all">{session.id}<br />{session.path ?? "原生文件未找到，显示平台已保存的执行记录。"}</div>)}</details> : null}
      </div>
    </div>
    {!following && <Button size="sm" className="absolute bottom-4 right-5 shadow-lg" onClick={() => { follow.current = true; setFollowing(true); if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }}><ArrowDown size={14} />回到最新</Button>}
  </section>;
}
