import type { AgentKind } from "./session.js";

export interface TranscriptEntry {
  id: string; sessionId: string; type: "input" | "message" | "thinking" | "tool_call" | "tool_result" | "image" | "activity" | "error";
  text: string; source: "native" | "platform"; timestamp?: string; tool?: string; callId?: string; input?: unknown; channel?: string; imageDataUrl?: string;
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
  const addImage = (mimeType: unknown, data: unknown, callId?: string) => {
    if (typeof mimeType !== "string" || !/^image\/(png|jpeg|gif|webp)$/.test(mimeType) || typeof data !== "string" || data.length > 600_000) return;
    add("image", "图片结果", { callId, imageDataUrl: `data:${mimeType};base64,${data}` });
  };
  const contentText = (content: any): string => typeof content === "string" ? content
    : Array.isArray(content) ? content.filter((part: any) => part.type === "text").map((part: any) => part.text ?? "").join("\n") : "";
  const contentImages = (content: any, callId?: string) => {
    if (!Array.isArray(content)) return;
    for (const part of content) {
      if (part.type === "image") addImage(part.source?.media_type ?? part.mimeType, part.source?.data ?? part.data, callId);
    }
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
  if (kind === "claude" && !record.isSidechain && ["user", "assistant"].includes(record.type)) {
    const message = record.message ?? {};
    const content = message.content;
    if (typeof content === "string") add(message.role === "assistant" ? "message" : "input", content);
    else for (const part of content ?? []) {
      if (part.type === "text") add(message.role === "assistant" ? "message" : "input", part.text);
      if (part.type === "thinking" && part.thinking) add("thinking", part.thinking);
      if (part.type === "tool_use") add("tool_call", part.name, { tool: part.name, callId: part.id, input: part.input });
      if (part.type === "image") addImage(part.source?.media_type ?? part.mimeType, part.source?.data ?? part.data);
      if (part.type === "tool_result") {
        add("tool_result", contentText(part.content), { callId: part.tool_use_id });
        contentImages(part.content, part.tool_use_id);
      }
    }
  }
  if (kind === "pi" && record.type === "message") {
    const message = record.message ?? {};
    const content = message.content;
    if (message.role === "toolResult") {
      add("tool_result", contentText(content), { callId: message.toolCallId, tool: message.toolName });
      contentImages(content, message.toolCallId);
    }
    else if (typeof content === "string") add(message.role === "assistant" ? "message" : "input", content);
    else for (const part of content ?? []) {
      if (part.type === "text") add(message.role === "assistant" ? "message" : "input", part.text);
      if (part.type === "thinking" && part.thinking) add("thinking", part.thinking);
      if (part.type === "toolCall") add("tool_call", part.name, { tool: part.name, callId: part.id, input: part.arguments });
      if (part.type === "image") addImage(part.mimeType, part.data);
    }
    if (message.errorMessage) add("error", message.errorMessage);
  }
  if (kind === "antigravity") {
    if (record.type === "USER_INPUT" && record.content) add("input", record.content);
    if (record.thinking) add("thinking", record.thinking);
    if (record.type === "PLANNER_RESPONSE" && record.content) add("message", record.content);
    if (record.type === "GENERIC" && record.content) add("activity", record.content);
    if (record.status === "ERROR" || record.error) add("error", record.error ?? record.content);
    if (record.truncated_fields?.length) for (const entry of entries) entry.truncated = true;
  }
  const parent = kind === "pi" && record.type !== "session" ? record.parentId
    : kind === "claude" && record.uuid && !record.isSidechain ? record.parentUuid : undefined;
  return { key, parent, entries };
}
