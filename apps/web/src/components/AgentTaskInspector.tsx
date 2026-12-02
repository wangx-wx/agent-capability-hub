import { Bot, ChevronRight, FolderOpen, Play, ShieldAlert, Square } from "lucide-react";
import { AGENT_NAMES, PERMISSION_MODE_NAMES, STATUS_NAMES, type AgentKind, type AgentWorkspace, type DiscussionDetail } from "../types/agents";
import { Badge, Button, CopyButton, cn } from "./ui";

const statusDot = (status: string) => {
  if (status === "running" || status === "starting") return "bg-[var(--primary)] animate-pulse";
  if (status === "waiting_approval" || status === "waiting_continue") return "bg-amber-500";
  if (status === "failed") return "bg-[var(--status-err)]";
  if (status === "ready" || status === "completed") return "bg-[var(--status-ok)]";
  return "bg-[var(--text-tertiary)]/50";
};

export function AgentTaskInspector({
  detail,
  project,
  connected,
  busy,
  onAction,
  onSelectAgent,
  onDownload,
}: {
  detail: DiscussionDetail;
  project?: AgentWorkspace;
  connected: boolean;
  busy: boolean;
  onAction: (name: "start" | "pause" | "cancel" | "continue") => void;
  onSelectAgent: (kind: AgentKind) => void;
  onDownload: () => void;
}) {
  const { discussion: topic, members } = detail;
  const approvals = detail.approvals ?? [];
  const ended = topic.status === "cancelled";

  return (
    <div className="h-full flex flex-col overflow-y-auto px-4 py-4 space-y-5 text-[12px]">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium tracking-wide text-[var(--text-tertiary)]">任务状态</span>
          <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-tertiary)]">
            <span className={cn("w-1.5 h-1.5 rounded-full", connected ? "bg-[var(--status-ok)]" : "bg-[var(--text-tertiary)]")} />
            {connected ? "实时同步" : "连接中"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="status" aria-label="任务状态">
          <Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>
            {STATUS_NAMES[topic.status] ?? topic.status}
          </Badge>
          {approvals.length > 0 && (
            <Badge tone="warn"><ShieldAlert size={11} className="inline mr-1" />待审批 {approvals.length}</Badge>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {((topic.status === "draft" && !!topic.goal) || ["paused", "failed", "interrupted"].includes(topic.status)) && (
            <Button size="sm" variant="primary" loading={busy} onClick={() => onAction("start")}>
              <Play size={12} />{topic.status === "draft" ? "开始任务" : topic.status === "paused" ? "继续任务" : "重试任务"}
            </Button>
          )}
          {topic.status === "waiting_continue" && (
            <Button size="sm" variant="primary" loading={busy} onClick={() => onAction("continue")}>
              <Play size={12} />继续下一轮
            </Button>
          )}
          {topic.status === "running" && (
            <Button size="sm" disabled={busy} onClick={() => onAction("pause")}>暂停任务</Button>
          )}
          {!ended && topic.status !== "draft" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAction("cancel")}>
              <Square size={12} />结束
            </Button>
          )}
        </div>
        {topic.error && <p role="alert" className="rounded-lg bg-[var(--status-err)]/10 p-2.5 text-xs text-[var(--status-err)] break-words">{topic.error}</p>}
      </section>

      {(topic.goal || topic.background) && (
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
          <h3 className="text-[11px] font-medium tracking-wide text-[var(--text-tertiary)]">任务说明</h3>
          <div className="rounded-xl bg-[var(--bg-subtle)]/70 p-3 space-y-2">
            {topic.goal && <p className="text-[13px] leading-6 text-[var(--text-primary)] whitespace-pre-wrap break-words">{topic.goal}</p>}
            {topic.background && (
              <p className="pt-2 border-t border-[var(--border-subtle)] text-xs leading-5 text-[var(--text-secondary)] whitespace-pre-wrap break-words">{topic.background}</p>
            )}
          </div>
        </section>
      )}

      <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
        <h3 className="text-[11px] font-medium tracking-wide text-[var(--text-tertiary)]">协作配置</h3>
        <dl className="space-y-1.5 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--text-tertiary)]">协作模式</dt>
            <dd className="text-[var(--text-primary)] font-medium">{topic.collaborationMode === "leader" ? "队长协调" : "群聊自由接力"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--text-tertiary)]">主理人</dt>
            <dd className="text-[var(--text-primary)] font-medium">{AGENT_NAMES[topic.hostKind]}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[var(--text-tertiary)]">权限模式</dt>
            <dd className="text-[var(--text-primary)] font-medium">{PERMISSION_MODE_NAMES[topic.permissionMode ?? "full_auto"] ?? "全自动放行"}</dd>
          </div>
          {project && (
            <div className="pt-1 space-y-1">
              <dt className="text-[var(--text-tertiary)] flex items-center gap-1"><FolderOpen size={12} />项目目录</dt>
              <dd className="font-mono text-[11px] text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-md px-2 py-1 break-all">{project.path}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
        <h3 className="text-[11px] font-medium tracking-wide text-[var(--text-tertiary)]">参与成员（{members.length}）</h3>
        <div className="space-y-2">
          {members.map(member => (
            <div key={member.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectAgent(member.kind)}
                  className="flex items-center gap-2 min-w-0 text-left hover:text-[var(--primary)] cursor-pointer"
                >
                  <span className={cn("w-2 h-2 rounded-full shrink-0", statusDot(member.status))} />
                  <Bot size={13} className="shrink-0 text-[var(--text-secondary)]" />
                  <span className="font-medium text-[var(--text-primary)] truncate">{AGENT_NAMES[member.kind]}</span>
                  {member.kind === topic.hostKind && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--primary)]">主理</span>}
                </button>
                <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">{STATUS_NAMES[member.status] ?? member.status}</span>
              </div>
              {member.role && <p className="text-[11px] text-[var(--text-secondary)] pl-4">{member.role}</p>}
              {member.prompt && (
                <details className="pl-4 text-[11px] text-[var(--text-tertiary)]">
                  <summary className="cursor-pointer flex items-center gap-1 list-none hover:text-[var(--text-secondary)]">
                    <ChevronRight size={11} />查看协作提示词
                  </summary>
                  <p className="mt-1.5 rounded-md bg-[var(--bg-subtle)] p-2 leading-5 text-[var(--text-secondary)] whitespace-pre-wrap break-words">{member.prompt}</p>
                </details>
              )}
            </div>
          ))}
        </div>
      </section>

      {topic.result && (
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <h3 className="text-[11px] font-medium tracking-wide text-[var(--text-tertiary)]">最新结果</h3>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={topic.result} label="复制结果" />
            <Button size="sm" variant="ghost" onClick={onDownload}>导出 Markdown</Button>
          </div>
        </section>
      )}
    </div>
  );
}
