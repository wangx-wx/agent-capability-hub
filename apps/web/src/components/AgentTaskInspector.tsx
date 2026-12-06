import { useState } from "react";
import { Eye, FolderOpen, Play, ShieldAlert, Square, Terminal } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { AGENT_NAMES, DEFAULT_AGENT_ROLE, PERMISSION_MODE_NAMES, STATUS_NAMES, type AgentKind, type AgentWorkspace, type DiscussionDetail, type TeamPromptPreview } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar } from "./AgentBrandIcon";
import { Badge, Button, CopyButton, Modal, cn } from "./ui";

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
  const [preview, setPreview] = useState<TeamPromptPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState<AgentKind | null>(null);
  const [previewError, setPreviewError] = useState("");

  const openPreview = async (kind: AgentKind) => {
    setPreviewLoading(kind);
    setPreviewError("");
    try {
      const data = await api<TeamPromptPreview>(`/api/agent-discussions/${topic.id}/agents/${kind}/prompt`);
      setPreview(data);
    } catch (reason) {
      setPreviewError(errorMessage(reason));
    } finally {
      setPreviewLoading(null);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-y-auto px-4 py-4 space-y-5 text-[12px]">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">任务控制</span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-tertiary)]">
            <span className={cn("w-1.5 h-1.5 rounded-full", connected ? "bg-[var(--status-ok)]" : "bg-[var(--text-tertiary)]")} />
            {connected ? "Live Sync" : "连接中"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={topic.status === "failed" ? "err" : topic.status === "completed" ? "ok" : "info"}>
            {STATUS_NAMES[topic.status] ?? topic.status}
          </Badge>
          {approvals.length > 0 && (
            <Badge tone="warn"><ShieldAlert size={11} className="inline mr-1" />待审批 {approvals.length}</Badge>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {["paused", "failed", "interrupted"].includes(topic.status) && (
            <Button size="sm" variant="primary" loading={busy} onClick={() => onAction("start")}>
              <Play size={12} />{topic.status === "paused" ? "继续任务" : "重试任务"}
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

      <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">编排配置</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-subtle)] p-2.5">
            <div className="text-[10.5px] text-[var(--text-tertiary)]">协作模式</div>
            <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5 truncate">{topic.collaborationMode === "leader" ? "队长协调" : "群聊自由接力"}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-subtle)] p-2.5">
            <div className="text-[10.5px] text-[var(--text-tertiary)]">权限模式</div>
            <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5 truncate">{PERMISSION_MODE_NAMES[topic.permissionMode ?? "full_auto"] ?? "全自动放行"}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-subtle)] p-2.5">
            <div className="text-[10.5px] text-[var(--text-tertiary)]">主理成员</div>
            <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5 truncate">{AGENT_NAMES[topic.hostKind]}</div>
          </div>
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-subtle)] p-2.5">
            <div className="text-[10.5px] text-[var(--text-tertiary)]">接力步数</div>
            <div className="text-xs font-semibold font-mono text-[var(--text-primary)] mt-0.5">{topic.relayCount ?? 0} / 6</div>
          </div>
        </div>
        {project && (
          <div className="rounded-xl bg-[var(--bg-subtle)]/80 border border-[var(--border-subtle)] p-2.5 space-y-1">
            <div className="text-[10.5px] text-[var(--text-tertiary)] flex items-center gap-1"><FolderOpen size={11} />项目目录</div>
            <div className="font-mono text-[11px] text-[var(--text-secondary)] break-all">{project.path}</div>
          </div>
        )}
      </section>

      <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">参与成员（{members.length}）</h3>
        <div className="space-y-2">
          {members.map(member => {
            const theme = AGENT_VISUAL_THEMES[member.kind];
            return (
              <div
                key={member.id}
                style={{ borderColor: theme.borderVar }}
                className="rounded-xl border bg-[var(--bg-canvas)]/70 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAgent(member.kind)}
                    className="flex items-center gap-2 min-w-0 text-left hover:text-[var(--primary)] cursor-pointer"
                  >
                    <AgentAvatar kind={member.kind} size="sm" />
                    <span className="font-semibold text-[var(--text-primary)] truncate">{AGENT_NAMES[member.kind]}</span>
                    {member.kind === topic.hostKind && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--primary)] font-medium">主理</span>
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-tertiary)] shrink-0">
                    <span className={cn("w-1.5 h-1.5 rounded-full", statusDot(member.status))} />
                    {STATUS_NAMES[member.status] ?? member.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">{member.role || DEFAULT_AGENT_ROLE}</p>
                {(member.enableSkills === false || member.enableMcp === false) && (
                  <div className="flex flex-wrap gap-1.5">
                    {member.enableSkills === false && <Badge tone="warn">已禁用 Skills</Badge>}
                    {member.enableMcp === false && <Badge tone="warn">已禁用 MCP</Badge>}
                  </div>
                )}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectAgent(member.kind)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Terminal size={11} />原生流
                  </button>
                  <button
                    type="button"
                    aria-label={`预览 ${AGENT_NAMES[member.kind]} 提示词`}
                    disabled={previewLoading === member.kind}
                    onClick={() => void openPreview(member.kind)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--primary)] hover:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-50"
                  >
                    <Eye size={11} />
                    {previewLoading === member.kind ? "加载中…" : "预览完整提示词"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {previewError && <p role="alert" className="text-[11px] text-[var(--status-err)]">{previewError}</p>}
      </section>

      {topic.result && (
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">最新结果</h3>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={topic.result} label="复制结果" />
            <Button size="sm" variant="ghost" onClick={onDownload}>导出 Markdown</Button>
          </div>
        </section>
      )}

      <Modal
        open={!!preview}
        onOpenChange={open => { if (!open) setPreview(null); }}
        title={preview ? `${AGENT_NAMES[preview.kind]} · 完整团队提示词` : "完整团队提示词"}
        description={preview?.injectionLabel}
      >
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={preview.isNativeSystemPrompt ? "ok" : "warn"}>
                {preview.isNativeSystemPrompt ? "原生 System / Developer 通道" : "Bootstrap Context（非原生 System Prompt）"}
              </Badge>
              <CopyButton value={preview.prompt} label="复制完整提示词" />
            </div>
            <pre
              aria-label="完整团队提示词预览"
              className="max-h-[60vh] overflow-auto rounded-xl bg-[var(--bg-subtle)] p-3.5 text-xs leading-6 font-mono whitespace-pre-wrap break-words text-[var(--text-primary)]"
            >
              {preview.prompt}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
