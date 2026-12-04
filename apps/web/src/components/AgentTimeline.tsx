import { useEffect, useRef, type CSSProperties } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowRight, Check, CheckCheck, Play, ShieldAlert, Terminal, User, X } from "lucide-react";
import { AGENT_NAMES, DEFAULT_AGENT_ROLE, STATUS_NAMES, type ApprovalDecision, type DiscussionDetail, type PendingApproval } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar, AgentMentionChip, isAgentKind } from "./AgentBrandIcon";
import { Badge, Button } from "./ui";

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
    <div
      role="region"
      aria-label="权限审批请求"
      className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-[var(--bg-surface)] to-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-sm)] space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold">
        <span className="flex items-center gap-2 text-amber-500">
          <ShieldAlert size={15} className="shrink-0" />
          <AgentAvatar kind={approval.kind} size="xs" />
          <span>{AGENT_NAMES[approval.kind] ?? approval.kind} 请求权限审批</span>
        </span>
        {approval.tool && <Badge tone="warn">{approval.tool}</Badge>}
      </div>
      {approval.command && (
        <pre className="rounded-xl bg-[var(--bg-code)] text-[var(--text-code)] border border-[var(--border-code)] px-3 py-2 text-xs font-mono whitespace-pre-wrap break-all">
          $ {approval.command}
        </pre>
      )}
      {approval.path && <p className="text-[11px] font-mono text-[var(--text-tertiary)] break-all">路径：{approval.path}</p>}
      {hasDetail && (
        <details className="text-xs text-[var(--text-tertiary)]">
          <summary className="cursor-pointer hover:text-[var(--text-secondary)]">查看原始请求参数</summary>
          <pre className="mt-1.5 max-h-48 overflow-auto rounded-xl bg-[var(--bg-subtle)] p-2.5 text-[11px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)]">
            {typeof approval.detail === "string" ? approval.detail : JSON.stringify(approval.detail, null, 2)}
          </pre>
        </details>
      )}
      <div className="flex flex-wrap gap-2 pt-0.5">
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
  const memberRoleMap = new Map(detail.members.map(member => [member.kind, member.role || DEFAULT_AGENT_ROLE]));

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [detail.messages.length, detail.discussion.status, streamingLen]);

  return (
    <section aria-label="协作主线" className="flex-1 min-h-0 flex flex-col">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-6">
        <div data-ach-timeline-content="true" className="max-w-[860px] mx-auto space-y-4">
          {!detail.messages.length && !runningMembers.length && (
            <div className="my-12 mx-auto max-w-md rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/80 p-7 text-center space-y-2">
              <div className="flex items-center justify-center gap-2 mb-2">
                {detail.members.map(member => <AgentAvatar key={member.id} kind={member.kind} size="md" />)}
              </div>
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">小队已就绪，等待你的第一条指令</p>
              <p className="text-[12.5px] leading-6 text-[var(--text-tertiary)]">
                在下方工作群聊中说明任务并 @成员 开始协作（例如 <code className="font-mono text-[var(--primary)]">@{detail.discussion.hostKind}</code> 请帮我…）。
              </p>
            </div>
          )}

          {detail.messages.map(message => {
            const isUser = message.sender === "user";
            const mentions = message.mentions ?? [];
            const timeText = new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

            if (isUser) {
              return (
                <div key={message.id} className="flex justify-end">
                  <article
                    aria-label={`${AGENT_NAMES[message.sender] ?? message.sender} 发言`}
                    className="max-w-[86%] rounded-2xl rounded-br-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 shadow-[var(--shadow-xs)] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-[var(--text-tertiary)]">
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                        <User size={12} />{AGENT_NAMES.user}
                      </span>
                      {message.recipient && <AgentMentionChip kind={message.recipient} prefix="→ @" />}
                      {mentions.filter(item => item !== message.recipient).map(item => (
                        <AgentMentionChip key={item} kind={item} />
                      ))}
                      <span className="font-mono">{timeText}</span>
                    </div>
                    <div className="text-[13px] leading-7 break-words [overflow-wrap:anywhere] [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[var(--bg-code)] [&_pre]:text-[var(--text-code)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:font-mono">
                      <Markdown remarkPlugins={[remarkGfm]}>{message.text}</Markdown>
                    </div>
                  </article>
                </div>
              );
            }

            const theme = isAgentKind(message.sender) ? AGENT_VISUAL_THEMES[message.sender] : null;
            const roleLabel = isAgentKind(message.sender) ? memberRoleMap.get(message.sender) : undefined;
            const handoffTargets = mentions.filter(target => target !== message.sender && isAgentKind(target));

            return (
              <div key={message.id} className="space-y-2.5">
                <article
                  aria-label={`${AGENT_NAMES[message.sender] ?? message.sender} 发言`}
                  className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-5 pr-4 py-3.5 shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)] transition-colors space-y-2.5"
                >
                  {theme && (
                    <span
                      aria-hidden="true"
                      style={theme.accentBarStyle}
                      className="absolute left-0 top-0 bottom-0 w-[3px]"
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <AgentAvatar kind={message.sender} size="md" />
                      <span className="font-semibold text-[13px] text-[var(--text-primary)]">
                        {AGENT_NAMES[message.sender] ?? message.sender}
                      </span>
                      {roleLabel && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          {roleLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        data-share-exclude="true"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--primary)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
                        onClick={() => onSelectAgent(message.sender)}
                      >
                        <Terminal size={11} />查看原生记录
                      </button>
                      <span className="text-[11px] font-mono text-[var(--text-tertiary)]">{timeText}</span>
                    </div>
                  </div>
                  <div className="text-[13px] leading-7 break-words [overflow-wrap:anywhere] [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[var(--bg-code)] [&_pre]:text-[var(--text-code)] [&_pre]:border [&_pre]:border-[var(--border-code)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:font-mono">
                    <Markdown remarkPlugins={[remarkGfm]}>{message.text}</Markdown>
                  </div>
                </article>

                {handoffTargets.length > 0 && (
                  <div className="flex items-center gap-2.5 px-3" aria-label="成员接力">
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--border-strong)] to-transparent" />
                    <div className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)] text-[11px] text-[var(--text-secondary)]">
                      <AgentAvatar kind={message.sender} size="xs" />
                      <span className="font-medium text-[var(--text-primary)]">{AGENT_NAMES[message.sender] ?? message.sender}</span>
                      <ArrowRight size={12} className="text-[var(--primary)]" />
                      {handoffTargets.map(target => (
                        <AgentMentionChip key={target} kind={target} />
                      ))}
                    </div>
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--border-strong)] to-transparent" />
                  </div>
                )}
              </div>
            );
          })}

          {runningMembers.map(member => {
            const theme = AGENT_VISUAL_THEMES[member.kind];
            return (
              <div
                key={member.id}
                style={{ borderColor: theme.borderVar, "--live-accent": theme.colorVar } as CSSProperties}
                className="ach-live-scan rounded-2xl border bg-[var(--bg-surface)] px-4 py-3.5 shadow-[var(--shadow-sm)] text-xs text-[var(--text-secondary)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5 font-semibold text-[13px] text-[var(--text-primary)]">
                    <AgentAvatar kind={member.kind} size="md" />
                    <span>{AGENT_NAMES[member.kind]} · {STATUS_NAMES[member.status] ?? member.status}…</span>
                    <span className="w-2 h-2 rounded-full animate-ping" style={{ background: theme.colorVar }} />
                  </span>
                  <button
                    type="button"
                    data-share-exclude="true"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    onClick={() => onSelectAgent(member.kind)}
                  >
                    <Terminal size={11} />查看实时过程
                  </button>
                </div>
                {member.text && (
                  <div className="max-h-48 overflow-y-auto rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-3 text-[12px] font-mono leading-6 whitespace-pre-wrap break-words text-[var(--text-primary)]">
                    {member.text}
                  </div>
                )}
              </div>
            );
          })}

          {detail.discussion.status === "waiting_continue" && (
            <div role="status" className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span>已达到本轮自动接力上限（6 步），你可以先查看上面的结果，再决定是否继续。</span>
              <Button size="sm" variant="primary" loading={busy} onClick={onContinue}><Play size={13} />继续下一轮（再跑 6 步）</Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
