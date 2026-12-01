export type AgentKind = "codex" | "claude" | "antigravity" | "pi";
export type CollaborationMode = "leader" | "direct";
export type PermissionMode = "full_auto" | "workspace_approval";
export type ApprovalDecision = "allow" | "allow_session" | "deny";
export interface ApprovalOption { id: string; label: string; kind?: string }
export interface CodingAgent { kind: AgentKind; name: string; installed: boolean; executable: string }
export interface AgentWorkspace { id: string; name: string; path: string; createdAt: string }
export interface Discussion {
  id: string; workspaceId: string; title: string; goal: string; background: string;
  status: string; stage: number; result: string | null; error: string | null; createdAt: string; updatedAt: string;
  hostKind: AgentKind; mode: "readonly" | "workspace_write";
  permissionMode?: PermissionMode;
  collaborationMode?: CollaborationMode; relayCount?: number;
}
export interface DiscussionMember { id: string; kind: AgentKind; role: string; prompt?: string; status: string; text: string; sessionId: string | null; error: string | null }
export interface DiscussionMessage { id: string; sequence: number; stage: number; sender: string; text: string; replyTo: string[]; mentions?: string[]; createdAt: string; recipient: string | null; inputStatus: string | null }
export interface AgentAssignment { id: string; agent: AgentKind; task: string; plan: string; round: number; mode: string; status: string }
export interface AgentRun { id: string; sequence: number; assignmentId: string | null; kind: AgentKind; role: string; mode: string; status: string; sessionId: string | null; error: string | null; startedAt: string; completedAt: string | null; partialText: string }
export interface PendingApproval { id: string; discussionId: string; runId: string; kind: AgentKind; tool?: string; command?: string; path?: string; detail?: unknown; options?: ApprovalOption[]; createdAt: string }
export const PERMISSION_MODE_NAMES: Record<PermissionMode, string> = {
  full_auto: "全自动放行",
  workspace_approval: "工作区审批",
};
export interface RunEvent { sequence: number; runId: string | null; type: string; createdAt: string; data: Record<string, unknown> }
export interface RunDetail { run: AgentRun & { prompt: string; output: string | null; changes: string | null }; events: RunEvent[] }
export interface DiscussionDetail { discussion: Discussion; members: DiscussionMember[]; messages: DiscussionMessage[]; assignments: AgentAssignment[]; runs: AgentRun[]; approvals?: PendingApproval[] }
export interface TranscriptEntry { id: string; sessionId: string; order: number; type: "input" | "message" | "thinking" | "tool_call" | "tool_result" | "activity" | "error";
  text: string; source: "native" | "platform"; timestamp?: string; tool?: string; callId?: string; input?: unknown; channel?: string; truncated?: boolean }
export interface TranscriptPage { entries: TranscriptEntry[]; sessions: Array<{ id: string; source: string; path?: string }>; previousCursor: string | null; total: number; generation: string }
export const AGENT_NAMES: Record<string, string> = { codex: "Codex", claude: "Claude Code", antigravity: "Antigravity CLI", pi: "Pi", user: "你" };
export const STAGE_NAMES = ["等待开始", "独立提案", "相互审阅", "修订方案", "汇总结果"];
export const STATUS_NAMES: Record<string, string> = {
  draft: "待开始", running: "进行中", paused: "已暂停", waiting_user: "等待你的指令",
  waiting_continue: "已达6步上限", waiting_approval: "等待审批", completed: "任务已完成",
  cancelled: "已取消", failed: "执行失败", interrupted: "执行中断", pending: "待命",
  queued: "等待执行", starting: "正在启动", ready: "就绪", stopped: "已停止",
  responded: "已回应", delivered: "已投递",
};
