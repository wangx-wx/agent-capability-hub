import type { AgentCommand, RecordMessage } from "./process.js";

export const AGENT_KINDS = ["codex", "claude", "antigravity", "pi"] as const;
export type AgentKind = typeof AGENT_KINDS[number];
export type AgentMode = "readonly" | "workspace_write";
export type PermissionMode = "full_auto" | "workspace_approval";
export interface AgentCapabilityToggles {
  enableMcp?: boolean;
  enableSkills?: boolean;
}
export type ApprovalDecision = "allow" | "allow_session" | "deny";
export interface ApprovalOption {
  id: string;
  label: string;
  kind?: string;
}
export type ApprovalResponse = ApprovalDecision | { decision: ApprovalDecision; optionId?: string };

export interface ApprovalRequest {
  id: string;
  kind: AgentKind;
  tool?: string;
  command?: string;
  path?: string;
  detail?: unknown;
  options?: ApprovalOption[];
}

export function normalizeApprovalResponse(response: ApprovalResponse): { decision: ApprovalDecision; optionId?: string } {
  if (typeof response === "string") return { decision: response };
  return { decision: response.decision, optionId: response.optionId };
}

export function formatCommand(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value;
  if (Array.isArray(value)) {
    const parts = value.map(item => String(item)).filter(Boolean);
    return parts.length ? parts.join(" ") : undefined;
  }
  return undefined;
}

export function capabilityToggleArgs(kind: AgentKind, toggles: AgentCapabilityToggles = {}): string[] {
  const args: string[] = [];
  if (kind === "pi") {
    if (toggles.enableMcp === false) args.push("--no-mcp");
    if (toggles.enableSkills === false) args.push("--no-skills");
  } else if (kind === "claude") {
    if (toggles.enableMcp === false) args.push("--strict-mcp-config");
    if (toggles.enableSkills === false) args.push("--disable-slash-commands");
  } else if (kind === "antigravity") {
    if (toggles.enableSkills === false) args.push("--include-default-customizations=false");
  }
  return args;
}

export function defaultAgentCommand(
  kind: AgentKind,
  sessionId: string,
  resumeSessionId?: string,
  permissionMode: PermissionMode = "full_auto",
  systemPrompt?: string,
  toggles: AgentCapabilityToggles = {},
): AgentCommand {
  const trimmedPrompt = systemPrompt?.trim();
  const toggleArgs = capabilityToggleArgs(kind, toggles);
  if (kind === "codex") return { executable: "codex", args: ["app-server", "--listen", "stdio://"] };
  if (kind === "antigravity") {
    return {
      executable: "agy",
      args: [
        "acp", "--stdio",
        ...(permissionMode === "full_auto" ? ["--dangerously-skip-permissions"] : []),
        ...toggleArgs,
      ],
    };
  }
  if (kind === "pi") {
    return {
      executable: "pi",
      args: [
        "--mode", "rpc", "--session-id", resumeSessionId ?? sessionId,
        ...(trimmedPrompt ? ["--append-system-prompt", trimmedPrompt] : []),
        ...toggleArgs,
      ],
    };
  }
  const permissionArgs = permissionMode === "full_auto"
    ? ["--permission-mode", "bypassPermissions", "--dangerously-skip-permissions"]
    : ["--permission-mode", "acceptEdits", "--permission-prompts", "host"];
  return {
    executable: "claude",
    args: [
      "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
      ...(resumeSessionId ? ["--resume", sessionId] : ["--session-id", sessionId]),
      ...permissionArgs,
      ...(trimmedPrompt ? ["--append-system-prompt", trimmedPrompt, "--system-prompt-snapshot", "off"] : []),
      ...toggleArgs,
    ],
  };
}

export function codexThreadParams(
  cwd: string,
  permissionMode: PermissionMode,
  systemPrompt?: string,
  config?: Record<string, unknown>,
) {
  const trimmedPrompt = systemPrompt?.trim();
  const base = permissionMode === "full_auto"
    ? { cwd, approvalPolicy: "never", sandbox: "danger-full-access" }
    : { cwd, approvalPolicy: "on-request", sandbox: "workspace-write" };
  return {
    ...base,
    ...(trimmedPrompt ? { developerInstructions: trimmedPrompt } : {}),
    ...(config && Object.keys(config).length ? { config } : {}),
  };
}

export function buildCodexApproval(event: RecordMessage): ApprovalRequest {
  const params = event.params ?? {};
  return {
    id: String(event.id),
    kind: "codex",
    tool: event.method,
    command: formatCommand(params.command ?? params.parsedCmd),
    path: typeof params.cwd === "string" ? params.cwd : (typeof params.path === "string" ? params.path : undefined),
    detail: params,
  };
}

export function codexApprovalReply(event: RecordMessage, response: ApprovalResponse): RecordMessage {
  const { decision } = normalizeApprovalResponse(response);
  const allowed = decision === "allow" || decision === "allow_session";
  if (event.method?.includes("permissions/requestApproval") && event.params?.permissions) {
    return { id: event.id, result: { permissions: allowed ? event.params.permissions : {}, scope: "turn" } };
  }
  return { id: event.id, result: { decision: allowed ? "accept" : "decline" } };
}

export function buildAntigravityApproval(event: RecordMessage): ApprovalRequest {
  const params = event.params ?? {};
  const toolCall = params.toolCall ?? {};
  const rawInput = toolCall.rawInput ?? {};
  const options: ApprovalOption[] = Array.isArray(params.options)
    ? params.options
      .filter((opt: any) => opt && typeof opt.optionId === "string")
      .map((opt: any) => ({ id: opt.optionId, label: String(opt.name ?? opt.title ?? opt.optionId), kind: opt.kind }))
    : [];
  const locationPath = Array.isArray(toolCall.locations) ? toolCall.locations.find((loc: any) => typeof loc?.path === "string")?.path : undefined;
  return {
    id: String(event.id),
    kind: "antigravity",
    tool: toolCall.title ?? "permission",
    command: formatCommand(rawInput.command ?? rawInput.CommandLine ?? rawInput.cmd),
    path: typeof rawInput.path === "string" ? rawInput.path
      : typeof rawInput.file_path === "string" ? rawInput.file_path
      : typeof rawInput.TargetFile === "string" ? rawInput.TargetFile
      : locationPath,
    detail: params,
    options: options.length ? options : undefined,
  };
}

export function antigravityApprovalReply(event: RecordMessage, response: ApprovalResponse): RecordMessage {
  const { decision, optionId } = normalizeApprovalResponse(response);
  const options = Array.isArray(event.params?.options) ? event.params.options : [];
  if (decision === "deny") {
    const rejectOpt = optionId ?? options.find((opt: any) => opt?.kind === "reject_once" || opt?.kind === "reject_always")?.optionId;
    return {
      jsonrpc: "2.0",
      id: event.id,
      result: { outcome: rejectOpt ? { outcome: "selected", optionId: rejectOpt } : { outcome: "cancelled" } },
    };
  }
  const preferredKind = decision === "allow_session" ? "allow_always" : "allow_once";
  const selectedId = optionId
    ?? options.find((opt: any) => opt?.kind === preferredKind)?.optionId
    ?? options.find((opt: any) => opt?.kind === "allow_once" || opt?.kind === "allow_always")?.optionId
    ?? options[0]?.optionId
    ?? "allow";
  return {
    jsonrpc: "2.0",
    id: event.id,
    result: { outcome: { outcome: "selected", optionId: selectedId } },
  };
}

export function buildClaudeApproval(event: RecordMessage): ApprovalRequest {
  const req = event.request ?? {};
  const input = req.input ?? {};
  return {
    id: String(event.request_id),
    kind: "claude",
    tool: req.tool_name,
    command: formatCommand(input.command),
    path: typeof input.file_path === "string" ? input.file_path : (typeof input.path === "string" ? input.path : undefined),
    detail: req,
  };
}

export function claudeApprovalReply(event: RecordMessage, response: ApprovalResponse): RecordMessage {
  const { decision } = normalizeApprovalResponse(response);
  const allowed = decision === "allow" || decision === "allow_session";
  const input = event.request?.input ?? {};
  return {
    type: "control_response",
    response: {
      subtype: "success",
      request_id: event.request_id,
      response: allowed
        ? { behavior: "allow", updatedInput: input }
        : { behavior: "deny", message: "用户拒绝了该权限请求" },
    },
  };
}
