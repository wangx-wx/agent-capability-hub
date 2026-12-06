import { JsonProcess, type AgentCommand, type RecordMessage } from "./process.js";
import { randomUUID } from "node:crypto";
import { nativeEvents, type AgentEvent } from "./native-events.js";
import { CodexStartup } from "./codex-startup.js";
import {
  AGENT_KINDS,
  antigravityApprovalReply,
  buildAntigravityApproval,
  buildClaudeApproval,
  buildCodexApproval,
  capabilityToggleArgs,
  claudeApprovalReply,
  codexApprovalReply,
  codexThreadParams,
  defaultAgentCommand,
  type AgentCapabilityToggles,
  type AgentKind,
  type AgentMode,
  type ApprovalDecision,
  type ApprovalOption,
  type ApprovalRequest,
  type ApprovalResponse,
  type PermissionMode,
} from "./adapters.js";

export {
  AGENT_KINDS,
  defaultAgentCommand,
  type AgentKind,
  type AgentMode,
  type ApprovalDecision,
  type ApprovalOption,
  type ApprovalRequest,
  type ApprovalResponse,
  type PermissionMode,
};

export interface AgentOptions {
  commands?: Partial<Record<AgentKind, AgentCommand>>;
  timeoutMs?: number;
  runTimeoutMs?: number;
  idleTimeoutMs?: number;
  toolTimeoutMs?: number;
  mode?: AgentMode;
  permissionMode?: PermissionMode;
  enableMcp?: boolean;
  enableSkills?: boolean;
  systemPrompt?: string;
  resumeSessionId?: string;
  outputBytes?: number;
  protocolBytes?: number;
  signal?: AbortSignal;
  onApproval?: (request: ApprovalRequest) => Promise<ApprovalResponse>;
}

export interface AgentSession {
  readonly id: string;
  readonly resumed: boolean;
  supplement(text: string): Promise<boolean>;
  run(prompt: string, onText?: (text: string) => void, onEvent?: (event: AgentEvent) => void): Promise<string>;
  close(): Promise<void>;
}

const DEFAULT_STARTUP_TIMEOUT_MS = 90_000;
const DEFAULT_IDLE_TIMEOUT_MS = 1_800_000;
const DEFAULT_TOOL_TIMEOUT_MS = 3_600_000;
const DEFAULT_RUN_TIMEOUT_MS = 7_200_000;

export async function startAgent(kind: AgentKind, cwd: string, options: AgentOptions = {}): Promise<AgentSession> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS;
  const runTimeoutMs = options.runTimeoutMs ?? options.timeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;
  const idleTimeoutMs = options.idleTimeoutMs ?? options.timeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
  const toolTimeoutMs = options.toolTimeoutMs ?? DEFAULT_TOOL_TIMEOUT_MS;
  const permissionMode: PermissionMode = options.permissionMode ?? "full_auto";

  let id = randomUUID() as string;
  if (kind === "claude" && options.resumeSessionId) id = options.resumeSessionId;
  let resumed = false;
  const trimmedSystemPrompt = options.systemPrompt?.trim();
  const toggles: AgentCapabilityToggles = {
    enableMcp: options.enableMcp,
    enableSkills: options.enableSkills,
  };
  const command = defaultAgentCommand(kind, id, options.resumeSessionId, permissionMode, trimmedSystemPrompt, toggles);
  const custom = options.commands?.[kind];
  const configured = custom ? {
    ...custom,
    args: [
      ...(custom.args ?? []),
      ...(options.resumeSessionId && ["claude", "pi"].includes(kind) ? [kind === "claude" ? "--resume" : "--session-id", options.resumeSessionId] : []),
      ...(trimmedSystemPrompt && ["claude", "pi"].includes(kind) ? ["--append-system-prompt", trimmedSystemPrompt] : []),
      ...capabilityToggleArgs(kind, toggles),
    ],
  } : command;

  const proc = new JsonProcess(configured, cwd, timeoutMs, options.protocolBytes, kind === "antigravity");
  const abort = () => { void proc.close(); };
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();

  try {
    if (kind === "codex") {
      const startup = new CodexStartup(proc);
      try {
        await proc.request("initialize", { clientInfo: { name: "agent_capability_hub", version: "0.1.0" }, capabilities: { experimentalApi: true } });
        proc.send({ method: "initialized", params: {} });
        const configOverrides: Record<string, unknown> = {};
        if (options.enableMcp === false) {
          try {
            const cfg = await proc.request("config/read", {});
            const mcpServers = cfg?.config?.mcp_servers;
            if (mcpServers && typeof mcpServers === "object") {
              for (const name of Object.keys(mcpServers)) {
                configOverrides[`mcp_servers.${name}.enabled`] = false;
              }
            }
          } catch { /* Graceful fallback if config/read is unavailable. */ }
        }
        if (options.enableSkills === false) {
          try {
            const listed = await proc.request("skills/list", { cwds: [cwd] });
            const entries = Array.isArray(listed?.data) ? listed.data : [];
            const seen = new Set<string>();
            const disabledSkills: Array<{ path: string; enabled: false }> = [];
            for (const entry of entries) {
              for (const skill of Array.isArray(entry?.skills) ? entry.skills : []) {
                if (typeof skill?.path === "string" && skill.enabled !== false && !seen.has(skill.path)) {
                  seen.add(skill.path);
                  disabledSkills.push({ path: skill.path, enabled: false });
                }
              }
            }
            if (disabledSkills.length) configOverrides["skills.config"] = disabledSkills;
          } catch { /* Graceful fallback if skills/list is unavailable. */ }
        }
        const params = codexThreadParams(cwd, permissionMode, trimmedSystemPrompt, configOverrides);
        let result;
        if (options.resumeSessionId) {
          try { result = await proc.request("thread/resume", { ...params, threadId: options.resumeSessionId }); resumed = true; }
          catch { result = await proc.request("thread/start", params); }
        } else {
          result = await proc.request("thread/start", params);
        }
        id = result.thread.id;
        await startup.wait(id, resumed, timeoutMs);
      } finally { startup.dispose(); }
    }

    if (kind === "antigravity") {
      const capabilities = await proc.request("initialize", {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
        clientInfo: { name: "agent_capability_hub", version: "0.1.0" },
      });
      let result;
      if (options.resumeSessionId && capabilities.agentCapabilities?.loadSession) {
        try { result = await proc.request("session/load", { sessionId: options.resumeSessionId, cwd, mcpServers: [] }); id = options.resumeSessionId; resumed = true; }
        catch { result = await proc.request("session/new", { cwd, mcpServers: [] }); id = result.sessionId; }
      } else {
        result = await proc.request("session/new", { cwd, mcpServers: [] });
        id = result.sessionId;
      }
      const modes = result.modes?.availableModes ?? [];
      const modeId = ["auto", "accept-edits", "agent", "edit", "default", "plan"].find(value => modes.some((mode: RecordMessage) => mode.id === value));
      if (!modeId || !modes.some((mode: RecordMessage) => mode.id === modeId)) throw new Error("Antigravity 未提供所需执行模式");
      await proc.request("session/set_mode", { sessionId: id, modeId });
    }

    if (kind === "pi") {
      id = (await proc.request("get_state", {}, false)).sessionId;
      resumed = id === options.resumeSessionId;
    }

    let busy = false;
    let activeTurnId: string | undefined;
    let bootstrapInjected = resumed;

    return {
      get id() { return id; },
      get resumed() { return resumed; },
      async supplement(text) {
        if (kind !== "codex" || !busy || !activeTurnId) return false;
        try {
          await proc.request("turn/steer", { threadId: id, expectedTurnId: activeTurnId, input: [{ type: "text", text }] }, true, 8000);
          return true;
        } catch { return false; }
      },
      async run(prompt, onText, onEvent) {
        if (busy) throw new Error("该 Agent 会话正在执行回合");
        if (proc.failure) throw proc.failure;
        busy = true;
        proc.resetBudget();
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
            const withStderr = (message: string) => proc.stderrTail ? `${message}：${proc.stderrTail}` : message;

            const touchActivity = () => { activityAt = Date.now(); };
            const requestApproval = (req: ApprovalRequest, reply: (response: ApprovalResponse) => void) => {
              pendingApprovals.add(req.id);
              void options.onApproval!(req).then(
                (response) => {
                  pendingApprovals.delete(req.id);
                  touchActivity();
                  if (!settled) reply(response);
                },
                () => {
                  pendingApprovals.delete(req.id);
                  touchActivity();
                  if (!settled) reply("deny");
                },
              );
            };
            const notify = (event: AgentEvent) => {
              if (event.type === "tool_call") tools.set(event.callId ?? event.tool ?? "tool", Date.now());
              if (event.type === "tool_result") tools.delete(event.callId ?? event.tool ?? "tool");
              if (event.type === "tool_call" || event.type === "tool_result" || event.text?.length) touchActivity();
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
              clearTimeout(timer);
              clearInterval(watchdog);
              proc.off("record", record);
              proc.off("failure", failed);
              proc.off("activity", touchActivity);
              if (error) reject(error); else resolve(text);
            };
            const failed = (error: Error) => finish(error);
            const append = (delta: string) => {
              if (settled) return;
              textBytes += Buffer.byteLength(delta);
              if (options.outputBytes !== undefined && textBytes > options.outputBytes) {
                finish(new Error("Agent 回答超过预算"));
                void proc.close();
                return;
              }
              text += delta;
              onText?.(delta);
              notify({ type: "text", text: delta });
            };

            const record = (event: RecordMessage) => {
              touchActivity();
              if (kind === "codex") {
                if (!event.params?.threadId || event.params.threadId === id) { pendingEvents.push(event); deliverEvents(); }
                if (event.method === "item/agentMessage/delta" && (!event.params.threadId || event.params.threadId === id)) {
                  deltas.push(event.params);
                  consumeDeltas();
                }
                if (event.method === "turn/completed") { completions.push(event.params.turn); completeCodex(); }
                if (event.id !== undefined && event.method) {
                  if (event.method.includes("requestApproval")) {
                    if (options.onApproval) {
                      requestApproval(buildCodexApproval(event), (res) => proc.send(codexApprovalReply(event, res)));
                    } else {
                      proc.send(codexApprovalReply(event, "deny"));
                    }
                  } else {
                    proc.send({ id: event.id, error: { code: -32601, message: "Unsupported client request" } });
                  }
                }
              }

              if (kind !== "codex") {
                for (const value of nativeEvents(kind, event)) notify(value);
              }

              if (kind === "antigravity") {
                const update = event.params?.update;
                if (event.method === "session/update" && update.sessionUpdate === "agent_message_chunk" && update.content.type === "text") {
                  append(update.content.text);
                }
                if (event.method === "session/request_permission") {
                  if (options.onApproval) {
                    requestApproval(buildAntigravityApproval(event), (res) => proc.send(antigravityApprovalReply(event, res)));
                  } else {
                    proc.send({ jsonrpc: "2.0", id: event.id, result: { outcome: { outcome: "cancelled" } } });
                    finish(new Error("Agent 请求超出当前执行模式的额外权限，请调整任务或原生配置后重试"));
                  }
                }
                if (event.id !== undefined && event.method && event.method !== "session/request_permission") {
                  proc.send({ jsonrpc: "2.0", id: event.id, error: { code: -32601, message: "Host capability unavailable" } });
                }
              }

              if (kind === "claude") {
                if (event.session_id) { id = event.session_id; resumed = !!options.resumeSessionId && id === options.resumeSessionId; }
                if (event.type === "control_request" && event.request?.subtype === "can_use_tool") {
                  if (options.onApproval) {
                    requestApproval(buildClaudeApproval(event), (res) => proc.send(claudeApprovalReply(event, res)));
                  } else {
                    finish(new Error("Claude 请求额外权限，讨论模式已停止，请调整任务后重试"));
                    void proc.close();
                  }
                }
                if (event.type === "assistant") {
                  for (const part of event.message.content) {
                    if (part.type === "text") append(part.text);
                  }
                }
                if (event.type === "result") finish(event.is_error ? new Error(event.result ?? event.subtype ?? "Claude 回合失败") : undefined);
              }

              if (kind === "pi") {
                const update = event.assistantMessageEvent;
                if (event.type === "message_update" && update?.type === "text_delta") append(update.delta);
                if (event.type === "message_end" && event.message?.errorMessage) runError = new Error(event.message.errorMessage);
                if (event.type === "extension_ui_request" && event.id !== undefined) {
                  proc.send({ type: "extension_ui_response", id: event.id, cancelled: true });
                }
                if (event.type === "agent_settled") finish(runError);
              }
            };

            const timer = setTimeout(() => { finish(new Error(withStderr("Agent 回合总时间超限"))); void proc.close(); }, runTimeoutMs);
            const watchdog = setInterval(() => {
              if (pendingApprovals.size > 0) return;
              const toolExpired = [...tools.values()].some(started => Date.now() - started > toolTimeoutMs);
              if (toolExpired || (!tools.size && Date.now() - activityAt > idleTimeoutMs)) {
                finish(new Error(withStderr(toolExpired ? "Agent 工具执行超时" : "Agent 空闲超时")));
                void proc.close();
              }
            }, Math.min(1000, Math.max(20, idleTimeoutMs / 4)));

            proc.on("record", record);
            proc.on("failure", failed);
            proc.on("activity", touchActivity);

            if (kind === "codex") {
              void proc.request("turn/start", { threadId: id, input: [{ type: "text", text: prompt }] })
                .then((result) => { turnId = result.turn.id; activeTurnId = turnId; deliverEvents(); consumeDeltas(); completeCodex(); })
                .catch(failed);
            } else if (kind === "antigravity") {
              const effectivePrompt = trimmedSystemPrompt && !bootstrapInjected
                ? `<team_bootstrap_context>\n${trimmedSystemPrompt}\n</team_bootstrap_context>\n\n${prompt}`
                : prompt;
              bootstrapInjected = true;
              void proc.request("session/prompt", { sessionId: id, prompt: [{ type: "text", text: effectivePrompt }] }, true, runTimeoutMs + 1000)
                .then((result) => finish(result.stopReason === "end_turn" ? undefined : new Error(`Antigravity 回合结束：${result.stopReason}`)), failed);
            } else if (kind === "pi") {
              void proc.request("prompt", { message: prompt }, false).then((result) => {
                if (result.disposition === "handled") finish(new Error("Pi 未启动本轮任务"));
              }, failed);
            } else {
              proc.send({ type: "user", message: { role: "user", content: prompt } });
            }
          });
        } finally { busy = false; }
      },
      close: () => { options.signal?.removeEventListener("abort", abort); return proc.close(); },
    };
  } catch (error) {
    options.signal?.removeEventListener("abort", abort);
    await proc.close();
    throw error;
  }
}
