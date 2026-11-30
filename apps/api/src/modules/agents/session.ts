import { JsonProcess, type AgentCommand, type RecordMessage } from "./process.js";
import { randomUUID } from "node:crypto";
import { nativeEvents, type AgentEvent } from "./native-events.js";
import { CodexStartup } from "./codex-startup.js";

export const AGENT_KINDS = ["codex", "claude", "antigravity", "pi"] as const;
export type AgentKind = typeof AGENT_KINDS[number];
export type AgentMode = "readonly" | "workspace_write";
export type ApprovalDecision = "allow" | "deny";
export interface ApprovalRequest {
  id: string;
  kind: AgentKind;
  tool?: string;
  command?: string;
  path?: string;
  detail?: unknown;
}
export interface AgentOptions {
  commands?: Partial<Record<AgentKind, AgentCommand>>;
  timeoutMs?: number;
  runTimeoutMs?: number;
  idleTimeoutMs?: number;
  toolTimeoutMs?: number;
  mode?: AgentMode;
  resumeSessionId?: string;
  outputBytes?: number;
  protocolBytes?: number;
  signal?: AbortSignal;
  onApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision>;
}
export interface AgentSession {
  readonly id: string;
  readonly resumed: boolean;
  supplement(text: string): Promise<boolean>;
  run(prompt: string, onText?: (text: string) => void, onEvent?: (event: AgentEvent) => void): Promise<string>;
  close(): Promise<void>;
}

export function defaultAgentCommand(kind: AgentKind, sessionId: string, resumeSessionId?: string): AgentCommand {
  if (kind === "codex") return { executable: "codex", args: ["app-server", "--listen", "stdio://"] };
  if (kind === "antigravity") return { executable: "agy", args: ["acp", "--stdio"] };
  if (kind === "pi") return { executable: "pi", args: ["--mode", "rpc", "--session-id", resumeSessionId ?? sessionId] };
  return {
    executable: "claude",
    args: ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
      ...(resumeSessionId ? ["--resume", sessionId] : ["--session-id", sessionId]), "--permission-mode", "acceptEdits"],
  };
}

export async function startAgent(kind: AgentKind, cwd: string, options: AgentOptions = {}): Promise<AgentSession> {
  const timeoutMs = options.timeoutMs ?? 90_000;
  const runTimeoutMs = options.runTimeoutMs ?? options.timeoutMs ?? 1_800_000;
  const idleTimeoutMs = options.idleTimeoutMs ?? options.timeoutMs ?? 300_000;
  let id = randomUUID() as string;
  if (kind === "claude" && options.resumeSessionId) id = options.resumeSessionId;
  let resumed = false;
  const command = defaultAgentCommand(kind, id, options.resumeSessionId);
  const custom = options.commands?.[kind];
  const configured = custom ? { ...custom, args: [...(custom.args ?? []),
    ...(options.resumeSessionId && ["claude", "pi"].includes(kind) ? [kind === "claude" ? "--resume" : "--session-id", options.resumeSessionId] : [])] } : command;
  const process = new JsonProcess(configured, cwd, timeoutMs, options.protocolBytes ?? 33554432, kind === "antigravity");
  const abort = () => { void process.close(); };
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();
  try {
    if (kind === "codex") {
    const startup = new CodexStartup(process);
    try {
    await process.request("initialize", { clientInfo: { name: "agent_capability_hub", version: "0.1.0" }, capabilities: { experimentalApi: true } });
    process.send({ method: "initialized", params: {} });
    const params = { cwd, approvalPolicy: "on-request", sandbox: "workspace-write" };
    let result;
    if (options.resumeSessionId) {
      try { result = await process.request("thread/resume", { ...params, threadId: options.resumeSessionId }); resumed = true; }
      catch { result = await process.request("thread/start", params); }
    } else result = await process.request("thread/start", params);
    id = result.thread.id;
    await startup.wait(id, resumed, timeoutMs);
    } finally { startup.dispose(); }
    }
    if (kind === "antigravity") {
      const capabilities = await process.request("initialize", { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: "agent_capability_hub", version: "0.1.0" } });
      let result;
      if (options.resumeSessionId && capabilities.agentCapabilities?.loadSession) {
        try { result = await process.request("session/load", { sessionId: options.resumeSessionId, cwd, mcpServers: [] }); id = options.resumeSessionId; resumed = true; }
        catch { result = await process.request("session/new", { cwd, mcpServers: [] }); id = result.sessionId; }
      } else { result = await process.request("session/new", { cwd, mcpServers: [] }); id = result.sessionId; }
      const modes = result.modes?.availableModes ?? [];
      const modeId = ["auto", "accept-edits", "agent", "edit", "default", "plan"].find(value => modes.some((mode: RecordMessage) => mode.id === value));
      if (!modeId || !modes.some((mode: RecordMessage) => mode.id === modeId)) throw new Error("Antigravity 未提供所需执行模式");
      await process.request("session/set_mode", { sessionId: id, modeId });
    }
    if (kind === "pi") { id = (await process.request("get_state", {}, false)).sessionId; resumed = id === options.resumeSessionId; }
    let busy = false;
    let activeTurnId: string | undefined;
    return {
      get id() { return id; },
      get resumed() { return resumed; },
      async supplement(text) {
        if (kind !== "codex" || !busy || !activeTurnId) return false;
        try {
          await process.request("turn/steer", { threadId: id, expectedTurnId: activeTurnId, input: [{ type: "text", text }] }, true, 8000);
          return true;
        } catch { return false; }
      },
      async run(prompt, onText, onEvent) {
        if (busy) throw new Error("该 Agent 会话正在执行回合");
        if (process.failure) throw process.failure;
        busy = true; process.resetBudget();
        try {
          return await new Promise<string>((resolve, reject) => {
            let text = "";
            let textBytes = 0;
            let settled = false;
            let runError: Error | undefined;
            let turnId: string | undefined;
            let activityAt = Date.now();
            const tools = new Map<string, number>();
            const pendingApprovals = new Set<string>();
            const withStderr = (message: string) => process.stderrTail ? `${message}：${process.stderrTail}` : message;
            const requestApproval = (req: ApprovalRequest, reply: (decision: ApprovalDecision) => void) => {
              pendingApprovals.add(req.id);
              void options.onApproval!(req).then(
                (decision) => {
                  pendingApprovals.delete(req.id);
                  activityAt = Date.now();
                  if (!settled) reply(decision);
                },
                () => {
                  pendingApprovals.delete(req.id);
                  activityAt = Date.now();
                  if (!settled) reply("deny");
                },
              );
            };
            const notify = (event: AgentEvent) => {
              if (event.type === "tool_call") tools.set(event.callId ?? event.tool ?? "tool", Date.now());
              if (event.type === "tool_result") tools.delete(event.callId ?? event.tool ?? "tool");
              if (event.type === "tool_call" || event.type === "tool_result" || event.text?.length) activityAt = Date.now();
              onEvent?.(event);
            };
            const deltas: Array<{ turnId?: string; delta: string }> = [];
            const consumeDeltas = () => {
              if (!turnId || settled) return;
              for (const delta of deltas.splice(0)) {
                if (delta.turnId && delta.turnId !== turnId) continue;
                append(delta.delta);
              }
            };
            const completions: RecordMessage[] = [];
            const pendingEvents: RecordMessage[] = [];
            const deliverEvents = () => {
              if (!turnId || settled) return;
              for (const event of pendingEvents.splice(0)) {
                if (event.params?.turnId && event.params.turnId !== turnId) continue;
                for (const value of nativeEvents(kind, event)) notify(value);
              }
            };
            const completeCodex = () => {
              const turn = completions.find((value) => value.id === turnId);
              if (turnId && turn) finish(turn.status === "completed" ? undefined : new Error(turn.error?.message ?? "Agent 回合未完成"));
            };
            const finish = (error?: Error) => {
              if (settled) return;
              settled = true;
              activeTurnId = undefined;
              clearTimeout(timer); clearInterval(watchdog); process.off("record", record); process.off("failure", failed);
              if (error) reject(error); else resolve(text);
            };
            const failed = (error: Error) => finish(error);
            const append = (delta: string) => {
              if (settled) return;
              textBytes += Buffer.byteLength(delta);
              if (textBytes > (options.outputBytes ?? 262144)) {
                finish(new Error("Agent 回答超过预算")); void process.close(); return;
              }
              text += delta; onText?.(delta); notify({ type: "text", text: delta });
            };
            const record = (event: RecordMessage) => {
              if (kind === "codex" && (!event.params?.threadId || event.params.threadId === id)) { pendingEvents.push(event); deliverEvents(); }
              if (kind !== "codex") for (const value of nativeEvents(kind, event)) notify(value);
              if (event.method === "item/agentMessage/delta" && (!event.params.threadId || event.params.threadId === id)) { deltas.push(event.params); consumeDeltas(); }
              if (event.method === "turn/completed") { completions.push(event.params.turn); completeCodex(); }
              if (event.id !== undefined && event.method?.includes("requestApproval")) {
                if (options.onApproval) {
                  requestApproval({
                    id: String(event.id),
                    kind: "codex",
                    tool: event.method,
                    command: event.params?.command,
                    path: event.params?.cwd ?? event.params?.path,
                    detail: event.params,
                  }, (decision) => process.send({ id: event.id, result: { decision: decision === "allow" ? "accept" : "decline" } }));
                } else {
                  process.send({ id: event.id, result: { decision: "decline" } });
                }
              }
              if (kind === "antigravity") {
                const update = event.params?.update;
                if (event.method === "session/update" && update.sessionUpdate === "agent_message_chunk" && update.content.type === "text") {
                  append(update.content.text);
                }
                if (event.method === "session/request_permission") {
                  if (options.onApproval) {
                    const allowOption = (event.params?.options ?? []).find((opt: any) => opt?.kind === "allow_once" || opt?.kind === "allow_always")?.optionId
                      ?? event.params?.options?.[0]?.optionId ?? "allow";
                    requestApproval({
                      id: String(event.id),
                      kind: "antigravity",
                      tool: event.params?.toolCall?.title ?? "permission",
                      detail: event.params,
                    }, (decision) => process.send({
                      jsonrpc: "2.0",
                      id: event.id,
                      result: { outcome: decision === "allow" ? { outcome: "selected", optionId: allowOption } : { outcome: "cancelled" } },
                    }));
                  } else {
                    process.send({ jsonrpc: "2.0", id: event.id, result: { outcome: { outcome: "cancelled" } } });
                    finish(new Error("Agent 请求超出当前执行模式的额外权限，请调整任务或原生配置后重试"));
                  }
                }
                if (event.id !== undefined && event.method && event.method !== "session/request_permission") process.send({ jsonrpc: "2.0", id: event.id, error: { code: -32601, message: "Host capability unavailable" } });
              }
              if (kind === "claude") {
                if (event.session_id) { id = event.session_id; resumed = !!options.resumeSessionId && id === options.resumeSessionId; }
                if (event.type === "control_request" && event.request?.subtype === "can_use_tool") {
                  if (options.onApproval) {
                    const input = event.request.input;
                    requestApproval({
                      id: String(event.request_id),
                      kind: "claude",
                      tool: event.request.tool_name,
                      command: typeof input?.command === "string" ? input.command : undefined,
                      path: typeof input?.file_path === "string" ? input.file_path : (typeof input?.path === "string" ? input.path : undefined),
                      detail: event.request,
                    }, (decision) => process.send({
                      type: "control_response",
                      response: {
                        subtype: "success",
                        request_id: event.request_id,
                        response: decision === "allow"
                          ? { behavior: "allow", updatedInput: input ?? {} }
                          : { behavior: "deny", message: "用户拒绝了该权限请求" },
                      },
                    }));
                  } else {
                    finish(new Error("Claude 请求额外权限，讨论模式已停止，请调整任务后重试")); void process.close();
                  }
                }
                if (event.type === "assistant") for (const part of event.message.content) {
                  if (part.type === "text") append(part.text);
                }
                if (event.type === "result") finish(event.is_error ? new Error(event.result ?? event.subtype ?? "Claude 回合失败") : undefined);
              }
              if (kind === "pi") {
                const update = event.assistantMessageEvent;
                if (event.type === "message_update" && update?.type === "text_delta") append(update.delta);
                if (event.type === "message_end" && event.message?.errorMessage) runError = new Error(event.message.errorMessage);
                if (event.type === "agent_settled") finish(runError);
              }
            };
            const timer = setTimeout(() => { finish(new Error(withStderr("Agent 回合总时间超限"))); void process.close(); }, runTimeoutMs);
            const watchdog = setInterval(() => {
              if (pendingApprovals.size > 0) return;
              const toolExpired = [...tools.values()].some(started => Date.now() - started > (options.toolTimeoutMs ?? 600_000));
              if (toolExpired || (!tools.size && Date.now() - activityAt > idleTimeoutMs)) {
                finish(new Error(withStderr(toolExpired ? "Agent 工具执行超时" : "Agent 空闲超时"))); void process.close();
              }
            }, Math.min(1000, Math.max(20, idleTimeoutMs / 4)));
            process.on("record", record); process.on("failure", failed);
            if (kind === "codex") void process.request("turn/start", { threadId: id, input: [{ type: "text", text: prompt }] })
              .then((result) => { turnId = result.turn.id; activeTurnId = turnId; deliverEvents(); consumeDeltas(); completeCodex(); }).catch(failed);
            else if (kind === "antigravity") void process.request("session/prompt", { sessionId: id, prompt: [{ type: "text", text: prompt }] }, true, runTimeoutMs + 1000)
              .then((result) => finish(result.stopReason === "end_turn" ? undefined : new Error(`Antigravity 回合结束：${result.stopReason}`)), failed);
            else if (kind === "pi") void process.request("prompt", { message: prompt }, false).then((result) => {
              if (result.disposition === "handled") finish(new Error("Pi 未启动本轮任务"));
            }, failed);
            else process.send({ type: "user", message: { role: "user", content: prompt } });
          });
        } finally { busy = false; }
      },
      close: () => { options.signal?.removeEventListener("abort", abort); return process.close(); },
    };
  } catch (error) { options.signal?.removeEventListener("abort", abort); await process.close(); throw error; }
}
