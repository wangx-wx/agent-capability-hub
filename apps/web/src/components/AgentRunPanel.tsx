import { AGENT_NAMES, STATUS_NAMES, type RunDetail } from "../types/agents";
import { Button, Modal } from "./ui";

export function AgentRunPanel({ detail, close }: { detail: RunDetail | null; close: () => void }) {
  const calls = detail?.events.filter(event => event.type === "tool_call") ?? [];
  const readable = detail?.events.filter(event => ["thinking", "error"].includes(event.type)) ?? [];
  const format = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const safeJson = (value: string) => { if (!value) return ""; try { return format(JSON.parse(value)); } catch { return value; } };
  return <Modal open={!!detail} onOpenChange={open => { if (!open) close(); }} title="运行详情" description={detail ? `${AGENT_NAMES[detail.run.kind]} · ${STATUS_NAMES[detail.run.status] ?? detail.run.status}` : undefined}>
    {detail && <section aria-label="运行详情" className="space-y-4 min-w-0 text-[13px]">
      <div className="flex flex-wrap justify-between gap-2"><span>{detail.run.role === "host" ? "主持人" : "执行成员"} · {detail.run.mode === "readonly" ? "只读" : "实施"}</span><Button size="sm" onClick={close}>关闭运行详情</Button></div>
      {detail.run.prompt && <details><summary className="cursor-pointer font-medium">实际发送的上下文</summary><pre className="mt-2 max-h-[320px] overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--bg-subtle)] p-3">{safeJson(detail.run.prompt)}</pre></details>}
      {detail.events.filter(event => event.data.nativePrompt).map(event => <details key={event.sequence}><summary className="cursor-pointer font-medium">当前回合收到的补充</summary><pre className="mt-2 whitespace-pre-wrap break-words">{String(event.data.nativePrompt)}</pre></details>)}
      {readable.map(event => <div key={event.sequence} className="rounded-md bg-[var(--bg-subtle)] p-3 whitespace-pre-wrap break-words"><strong>{event.type === "thinking" ? "公开分析说明" : "错误"}</strong><p className="mt-1">{String(event.data.text ?? event.data.error ?? "")}</p></div>)}
      <div className="space-y-2"><h3 className="font-medium">工具调用</h3>
        {!calls.length && <p className="text-[var(--text-tertiary)]">此运行尚无已记录的工具调用。</p>}
        {calls.map(call => {
          const result = detail.events.find(event => event.type === "tool_result" && event.data.callId === call.data.callId);
          const duration = result ? Math.max(0, Date.parse(result.createdAt) - Date.parse(call.createdAt)) : undefined;
          return <details key={call.sequence} className="rounded-md border border-[var(--border-subtle)] p-3">
            <summary className="cursor-pointer break-words">{String(call.data.tool)} · {String(call.data.callId ?? "无调用标识")}</summary>
            <p className="mt-2 text-[var(--text-secondary)]">{duration === undefined ? "尚无完成记录" : `${duration} ms · ${String(result?.data.status ?? "已返回")}`}</p>
            <pre className="mt-2 max-h-[240px] overflow-auto whitespace-pre-wrap break-words">{format(call.data.input)}</pre>
            {result && <pre className="mt-2 max-h-[320px] overflow-auto whitespace-pre-wrap break-words">{String(result.data.output ?? "")}</pre>}
          </details>;
        })}
        {detail.events.filter(event => event.type === "tool_result" && !calls.some(call => call.data.callId === event.data.callId)).map(result =>
          <details key={result.sequence} className="rounded-md border border-[var(--border-subtle)] p-3"><summary className="cursor-pointer">工具结果 · {String(result.data.callId ?? "无调用标识")}（缺少调用记录）</summary><pre className="mt-2 max-h-[320px] overflow-auto whitespace-pre-wrap break-words">{String(result.data.output ?? "")}</pre></details>)}
      </div>
      {detail.run.changes && <details><summary className="cursor-pointer font-medium">实施前后变更证据</summary><pre className="mt-2 max-h-[320px] overflow-auto whitespace-pre-wrap break-words">{format(JSON.parse(detail.run.changes))}</pre></details>}
      {detail.run.error && <p role="alert" className="text-[var(--status-err)]">{detail.run.error}</p>}
    </section>}
  </Modal>;
}
