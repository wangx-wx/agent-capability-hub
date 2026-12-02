import { useEffect, useRef } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Check, CheckCheck, Play, ShieldAlert, User, X } from "lucide-react";
import { AGENT_NAMES, STATUS_NAMES, type ApprovalDecision, type DiscussionDetail, type PendingApproval } from "../types/agents";
import { Badge, Button, cn } from "./ui";

export function ApprovalCard({
  approval,
  busy,
  onResolve,
}: {
  approval: PendingApproval;
  busy: boolean;
  onResolve: (id: string, decision: ApprovalDecision, optionId?: string) => void;
}) {
  const hasDetail = approval.detail !== undefined && approval.detail !== null;
  const nativeOptions = approval.options ?? [];
  return (
    <div role="region" aria-label="权限审批请求" className="rounded-xl border border-amber-500/40 bg-[var(--accent-soft)] p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-medium">
        <span className="flex items-center gap-2">
          <ShieldAlert size={15} className="text-amber-500 shrink-0" />
          {AGENT_NAMES[approval.kind] ?? approval.kind} 请求权限审批
        </span>
        {approval.tool && <Badge tone="info">{approval.tool}</Badge>}
      </div>
      {approval.command && <pre className="rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs font-mono whitespace-pre-wrap break-all">{approval.command}</pre>}
      {approval.path && <p className="text-xs text-[var(--text-secondary)] break-all">路径：{approval.path}</p>}
      {hasDetail && (
        <details className="text-xs text-[var(--text-tertiary)]">
          <summary className="cursor-pointer hover:text-[var(--text-secondary)]">查看原始请求参数</summary>
          <pre className="mt-1.5 max-h-48 overflow-auto rounded-lg bg-[var(--bg-subtle)] p-2.5 text-[11px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)]">
            {typeof approval.detail === "string" ? approval.detail : JSON.stringify(approval.detail, null, 2)}
          </pre>
        </details>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {nativeOptions.length > 0 ? (
          <>
            {nativeOptions.map(opt => {
              const isReject = opt.kind?.startsWith("reject");
              const decision: ApprovalDecision = isReject ? "deny" : opt.kind === "allow_always" ? "allow_session" : "allow";
              return (
                <Button key={opt.id} size="sm" variant={isReject ? "ghost" : "primary"} disabled={busy} onClick={() => onResolve(approval.id, decision, opt.id)}>
                  {opt.label}
                </Button>
              );
            })}
            {!nativeOptions.some(opt => opt.kind?.startsWith("reject")) && (
              <Button size="sm" disabled={busy} onClick={() => onResolve(approval.id, "deny")}><X size={13} />拒绝</Button>
            )}
          </>
        ) : (
          <>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => onResolve(approval.id, "allow")}><Check size={13} />允许本次</Button>
            <Button size="sm" disabled={busy} onClick={() => onResolve(approval.id, "allow_session")}><CheckCheck size={13} />本任务允许同类</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onResolve(approval.id, "deny")}><X size={13} />拒绝</Button>
          </>
        )}
      </div>
    </div>
  );
}

export function AgentTimeline({
  detail,
  busy,
  onContinue,
  onSelectAgent,
}: {
  detail: DiscussionDetail;
  busy: boolean;
  onContinue: () => void;
  onSelectAgent: (kind: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const runningMembers = detail.members.filter(member => ["starting", "running", "waiting_approval"].includes(member.status));
  const streamingLen = runningMembers.reduce((sum, item) => sum + item.text.length, 0);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [detail.messages.length, detail.discussion.status, streamingLen]);

  return (
    <section aria-label="协作主线" className="flex-1 min-h-0 flex flex-col">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-6">
        <div className="max-w-[780px] mx-auto space-y-4">
          {!detail.messages.length && !runningMembers.length && (
            <div className="py-12 text-center text-[13px] text-[var(--text-tertiary)]">
              在下方工作群聊中说明任务并 @成员 开始协作（例如 @codex 请帮我…）。
            </div>
          )}

          {detail.messages.map(message => {
            const isUser = message.sender === "user";
            const mentions = message.mentions ?? [];
            return (
              <article
                key={message.id}
                aria-label={`${AGENT_NAMES[message.sender] ?? message.sender} 发言`}
                className={cn(
                  "rounded-xl border p-4 space-y-2",
                  isUser ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    {isUser ? <User size={14} /> : <Bot size={14} className="text-[var(--primary)]" />}
                    <span>{AGENT_NAMES[message.sender] ?? message.sender}</span>
                    {!isUser && (
                      <button type="button" className="text-[11px] font-normal text-[var(--primary)] hover:underline cursor-pointer" onClick={() => onSelectAgent(message.sender)}>
                        查看原生记录
                      </button>
                    )}
                    {isUser && message.recipient && <span className="text-[11px] text-[var(--text-tertiary)]">→ @{message.recipient}</span>}
                    {mentions.length > 0 && (
                      <span className="text-[11px] text-[var(--text-tertiary)]">
                        {mentions.map(item => `@${item}`).join(" ")}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-tertiary)]">
                    {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                </div>
                <div className="text-[13px] leading-7 break-words [overflow-wrap:anywhere] [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[var(--bg-subtle)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:font-mono">
                  <Markdown remarkPlugins={[remarkGfm]}>{message.text}</Markdown>
                </div>
              </article>
            );
          })}

          {runningMembers.map(member => (
            <div key={member.id} className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 px-4 py-3 text-xs text-[var(--text-secondary)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <Bot size={14} className="text-[var(--primary)]" />
                  {AGENT_NAMES[member.kind]} · {STATUS_NAMES[member.status] ?? member.status}…
                </span>
                <button type="button" className="text-[var(--primary)] hover:underline cursor-pointer" onClick={() => onSelectAgent(member.kind)}>
                  查看实时过程
                </button>
              </div>
              {member.text && (
                <div className="max-h-48 overflow-y-auto rounded-lg bg-[var(--bg-subtle)] p-2.5 text-[12px] leading-6 whitespace-pre-wrap break-words text-[var(--text-primary)]">
                  {member.text}
                </div>
              )}
            </div>
          ))}

          {detail.discussion.status === "waiting_continue" && (
            <div role="status" className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span>已达到本轮自动接力上限（6 步），你可以先查看上面的结果，再决定是否继续。</span>
              <Button size="sm" variant="primary" loading={busy} onClick={onContinue}><Play size={13} />继续下一轮（再跑 6 步）</Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
