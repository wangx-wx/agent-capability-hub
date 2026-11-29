import type { AgentKind } from "./session.js";

export interface TranscriptEntry {
  id: string; sessionId: string; type: "input" | "message" | "thinking" | "tool_call" | "tool_result" | "activity" | "error";
  text: string; source: "native" | "platform"; timestamp?: string; tool?: string; callId?: string; input?: unknown; channel?: string;
  truncated?: boolean;
}
export interface TranscriptNode { key: string; parent?: string | null; entries: TranscriptEntry[] }
const body = (value: unknown): string => typeof value === "string" ? value : JSON.stringify(value ?? "", null, 2);
const argumentsValue = (value: unknown) => { if (typeof value !== "string") return value; try { return JSON.parse(value); } catch { return value; } };

export function transcriptRecord(kind: AgentKind, sessionId: string, record: Record<string, any>, line: number): TranscriptNode {
  const key = String(record.uuid ?? record.id ?? record.ordinal ?? record.step_index ?? line);
  const entries: TranscriptEntry[] = [];
  const add = (type: TranscriptEntry["type"], text: unknown, extra: Partial<TranscriptEntry> = {}) => {
    const value = body(text);
    entries.push({ id: `${sessionId}:${key}:${entries.length}`, sessionId, type, text: value.slice(0, 262144), source: "native",
      timestamp: record.timestamp ?? record.created_at, ...(value.length > 262144 ? { truncated: true } : {}), ...extra });
  };
  if (kind === "codex" && record.type === "response_item") {
    const item = record.payload ?? {};
    if (item.type === "message") {
      const text = (item.content ?? []).map((part: any) => part.text ?? "").join("\n");
      if (text) add(item.role === "assistant" ? (item.channel === "analysis" ? "thinking" : "message") : "input", text, { channel: item.channel ?? item.role });
    }
    if (item.type === "reasoning") for (const part of item.summary ?? []) if (part.text) add("thinking", part.text);
    if (["function_call", "custom_tool_call"].includes(item.type)) add("tool_call", item.name, { tool: item.name, callId: item.call_id, input: argumentsValue(item.arguments ?? item.input) });
    if (["function_call_output", "custom_tool_call_output"].includes(item.type)) add("tool_result", item.output, { callId: item.call_id });
  }
  return { key, entries };
}
