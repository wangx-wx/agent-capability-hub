import type { RecordMessage } from "./process.js";

export interface AgentEvent {
  type: "text" | "thinking" | "tool_call" | "tool_result" | "status" | "error";
  text?: string; callId?: string; tool?: string; input?: unknown; output?: string; status?: string;
}
const contentText = (value: any): string => typeof value === "string" ? value : Array.isArray(value)
  ? value.map(part => part.text ?? part.content?.text ?? "").join("\n") : JSON.stringify(value ?? "");

export function nativeEvents(kind: string, event: RecordMessage): AgentEvent[] {
  if (kind === "codex") {
    if (event.method === "item/reasoning/summaryTextDelta") return [{ type: "thinking", text: event.params.delta }];
    const item = event.params?.item;
    if (item && ["item/started", "item/completed"].includes(event.method) && ["commandExecution", "fileChange", "mcpToolCall", "webSearch"].includes(item.type)) {
      const tool = item.type === "commandExecution" ? "exec_command" : item.tool ?? item.type;
      return event.method === "item/started"
        ? [{ type: "tool_call", callId: item.id, tool, input: item.arguments ?? { command: item.command, changes: item.changes, query: item.query } }]
        : [{ type: "tool_result", callId: item.id, tool, output: contentText(item.aggregatedOutput ?? item.result ?? item.output ?? item.changes), status: item.status }];
    }
  }
  if (kind === "claude") {
    const parts = event.message?.content;
    if (Array.isArray(parts)) return parts.flatMap((part: any): AgentEvent[] => {
      if (part.type === "thinking") return [{ type: "thinking", text: part.thinking }];
      if (part.type === "tool_use") return [{ type: "tool_call", callId: part.id, tool: part.name, input: part.input }];
      if (part.type === "tool_result") return [{ type: "tool_result", callId: part.tool_use_id, output: contentText(part.content), status: part.is_error ? "failed" : "completed" }];
      return [];
    });
  }
  if (kind === "pi") {
    if (event.assistantMessageEvent?.type === "thinking_delta") return [{ type: "thinking", text: event.assistantMessageEvent.delta }];
    if (event.type === "tool_execution_start") return [{ type: "tool_call", callId: event.toolCallId, tool: event.toolName, input: event.args }];
    if (event.type === "tool_execution_end") return [{ type: "tool_result", callId: event.toolCallId, tool: event.toolName, output: contentText(event.result?.content), status: event.isError ? "failed" : "completed" }];
  }
  if (kind === "antigravity" && event.method === "session/update") {
    const update = event.params?.update;
    if (update?.sessionUpdate === "agent_thought_chunk" && update.content?.type === "text") return [{ type: "thinking", text: update.content.text }];
    if (update?.sessionUpdate === "tool_call") return [{ type: "tool_call", callId: update.toolCallId, tool: update.title, input: update.rawInput }];
    if (update?.sessionUpdate === "tool_call_update" && ["completed", "failed"].includes(update.status)) return [{ type: "tool_result", callId: update.toolCallId,
      tool: update.title, output: contentText(update.rawOutput ?? update.content?.map((part: any) => part.content)), status: update.status }];
  }
  return [];
}
