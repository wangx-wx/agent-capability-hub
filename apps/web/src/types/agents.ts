export type AgentKind = "codex" | "claude" | "antigravity" | "pi";
export interface CodingAgent { kind: AgentKind; name: string; installed: boolean; executable: string }
export interface AgentWorkspace { id: string; name: string; path: string; createdAt: string }
export interface Discussion {
  id: string; workspaceId: string; title: string; goal: string; background: string;
  status: string; stage: number; result: string | null; error: string | null; createdAt: string; updatedAt: string;
}
export interface DiscussionMember { id: string; kind: AgentKind; role: string; status: string; text: string; sessionId: string | null; error: string | null }
export interface DiscussionMessage { id: string; sequence: number; stage: number; sender: string; text: string; replyTo: string[]; createdAt: string }
export interface DiscussionDetail { discussion: Discussion; members: DiscussionMember[]; messages: DiscussionMessage[] }
export const AGENT_NAMES: Record<string, string> = { codex: "Codex", claude: "Claude Code", antigravity: "Antigravity CLI", pi: "Pi", user: "你" };
export const STAGE_NAMES = ["等待开始", "独立提案", "相互审阅", "修订方案", "汇总结果"];
export const STATUS_NAMES: Record<string, string> = { draft: "待开始", running: "进行中", paused: "已暂停", completed: "讨论已完成", cancelled: "已取消", failed: "执行失败", interrupted: "执行中断", pending: "等待开始", starting: "正在启动", ready: "等待下一轮", stopped: "已停止" };
