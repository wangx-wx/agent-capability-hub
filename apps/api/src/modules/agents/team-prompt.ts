import type { AgentKind } from "./adapters.js";

export const DEFAULT_ROLE = "通用软件工程师";

export interface RoleTemplate {
  role: string;
  capabilities: string;
  responsibilities: string;
}

export const ROLE_TEMPLATES: readonly RoleTemplate[] = [
  {
    role: DEFAULT_ROLE,
    capabilities: "需求分析、架构设计、前后端编码实现、测试验证与问题排查",
    responsibilities: "围绕任务目标推进研发落地，主动识别风险并与群内同事高效协作",
  },
  {
    role: "后端与架构工程师",
    capabilities: "系统架构设计、接口契约、数据建模、性能优化与稳定性保障",
    responsibilities: "负责服务端设计与核心逻辑实现，确保接口清晰、数据安全与可维护性",
  },
  {
    role: "前端与交互工程师",
    capabilities: "页面架构、组件设计、交互体验、状态管理与浏览器端验证",
    responsibilities: "负责界面呈现与交互体验落地，确保视觉一致性与端到端可用性",
  },
  {
    role: "测试与质量工程师",
    capabilities: "测试策略设计、边界用例挖掘、自动化回归、缺陷定位与验收评估",
    responsibilities: "负责质量把关与验收验证，识别回归风险并输出清晰的验证结论",
  },
  {
    role: "产品与需求分析",
    capabilities: "需求拆解、场景梳理、交互流程定义、验收标准制定与方案评审",
    responsibilities: "澄清业务边界与用户价值，协助团队对齐方案和交付标准",
  },
];

const AGENT_LABELS: Record<AgentKind, string> = {
  claude: "Claude Code",
  codex: "Codex",
  antigravity: "Antigravity CLI",
  pi: "Pi",
};

export type PromptInjectionMode =
  | "native_append_system_prompt"
  | "native_developer_instructions"
  | "bootstrap_context";

export interface PromptInjectionInfo {
  injectionMode: PromptInjectionMode;
  injectionLabel: string;
  isNativeSystemPrompt: boolean;
}

export function promptInjectionInfo(kind: AgentKind): PromptInjectionInfo {
  if (kind === "claude") {
    return {
      injectionMode: "native_append_system_prompt",
      injectionLabel: "原生系统提示词追加（--append-system-prompt）",
      isNativeSystemPrompt: true,
    };
  }
  if (kind === "codex") {
    return {
      injectionMode: "native_developer_instructions",
      injectionLabel: "原生 Developer 指令（thread developerInstructions）",
      isNativeSystemPrompt: true,
    };
  }
  if (kind === "pi") {
    return {
      injectionMode: "native_append_system_prompt",
      injectionLabel: "原生系统提示词追加（--append-system-prompt）",
      isNativeSystemPrompt: true,
    };
  }
  return {
    injectionMode: "bootstrap_context",
    injectionLabel: "Bootstrap Context（首轮前置注入，非原生 System Prompt）",
    isNativeSystemPrompt: false,
  };
}

export interface TeamMemberProfile {
  kind: string;
  role: string;
  prompt?: string;
}

export interface BuildTeamPromptParams {
  kind: AgentKind;
  workspacePath: string;
  title: string;
  members: readonly TeamMemberProfile[];
  teamProtocol?: string;
  collaborationProtocol?: string;
}

export const DEFAULT_TEAM_PROTOCOL = [
  "## Team Protocol",
  "- 你是当前工作群聊中的正式团队员工，不是孤立完成一切的单个助手；CLI 决定你可用的工具，岗位决定你当前负责的工作重心，但不限制你的实际工程能力。",
  "- 平台采用按需唤醒机制：回复正文中一旦出现 @成员名，系统就会立即唤醒该同事并开启新一轮执行。",
  "- 严格区分「唤醒」与「提及」：仅在确实需要对方协助、评审、补充或接手时，才在回复中写 @成员名；当你向用户汇报、总结成果、引用或提及同事且不需要对方继续回复时，严禁加 @ 符号，直接写不带 @ 的名称（例如写「我和 Codex 已完成评估」，绝不要写「我和 @codex 已完成评估」）。",
  "- 协作主线仅保留用户消息与各成员的最终回复（不含思考过程与工具日志）。",
  "- 严格遵守群成员边界：只能唤醒下方「Team Context」中实际已加入群聊的成员，严禁臆造、提及或 @ 群聊之外的员工。",
].join("\n");

export const DEFAULT_COLLABORATION_PROTOCOL = [
  "## Collaboration Protocol",
  "- 你可以根据任务需要自由协作：独立完成、向同事征求专业意见、委派子任务、完成当前部分后交接给同事，或根据需要多次邀请不同同事。",
  "- 建议每次回复只 @ 一位最合适的同事，避免无意义的 @ 或模糊委派；当你已收敛完结论、准备直接交付给用户时，务必检查全文不包含任何 @同事，避免误唤醒对方做多余附和。",
  "- 当你 @ 其他成员请求协助或交接时，回复中必须清晰说明以下 5 项：",
  "  1. 工作背景：当前目标与上下文；",
  "  2. 具体任务：明确希望对方做什么；",
  "  3. 已有成果：你已完成的代码、结论或中间产物；",
  "  4. 参考资料：相关文件路径、接口或关键约束；",
  "  5. 验收标准：完成后需满足的具体条件。",
].join("\n");

export interface BuiltTeamPrompt extends PromptInjectionInfo {
  kind: AgentKind;
  prompt: string;
  sections: {
    teamProtocol: string;
    collaborationProtocol: string;
    agentIdentity: string;
    teamContext: string;
    additionalInstructions: string;
  };
}

function resolveProfile(roleInput: string): RoleTemplate {
  const role = roleInput.trim() || DEFAULT_ROLE;
  const matched = ROLE_TEMPLATES.find(item => item.role === role);
  if (matched) return matched;
  return {
    role,
    capabilities: `${role}相关专业能力，以及通用软件工程与工具使用能力`,
    responsibilities: `以「${role}」岗位推进当前任务中对应部分的设计、实现或验证，并与团队顺畅配合`,
  };
}

export function buildTeamPrompt(params: BuildTeamPromptParams): BuiltTeamPrompt {
  const selfMember = params.members.find(item => item.kind === params.kind);
  const customPrompt = selfMember?.prompt?.trim() ?? "";
  if (customPrompt.startsWith("## Team Protocol") && !params.teamProtocol && !params.collaborationProtocol) {
    return {
      kind: params.kind,
      ...promptInjectionInfo(params.kind),
      prompt: customPrompt,
      sections: {
        teamProtocol: "",
        collaborationProtocol: "",
        agentIdentity: "",
        teamContext: "",
        additionalInstructions: customPrompt,
      },
    };
  }

  const selfProfile = resolveProfile(selfMember?.role ?? "");
  const others = params.members.filter(item => item.kind !== params.kind);
  const cliName = AGENT_LABELS[params.kind] ?? params.kind;

  const rawTeam = params.teamProtocol?.trim();
  const teamProtocol = rawTeam
    ? (rawTeam.startsWith("## ") ? rawTeam : `## Team Protocol\n${rawTeam}`)
    : DEFAULT_TEAM_PROTOCOL;

  const rawCollab = params.collaborationProtocol?.trim();
  const collaborationProtocol = rawCollab
    ? (rawCollab.startsWith("## ") ? rawCollab : `## Collaboration Protocol\n${rawCollab}`)
    : DEFAULT_COLLABORATION_PROTOCOL;

  const agentIdentity = [
    "## Agent Identity",
    `- 成员名称：${params.kind}（${cliName}，被唤醒标识：@${params.kind}）`,
    `- 使用工具：${cliName}`,
    `- 当前岗位：${selfProfile.role}`,
    `- 专业能力：${selfProfile.capabilities}`,
    `- 工作职责：${selfProfile.responsibilities}`,
  ].join("\n");

  const memberLines = params.members.map(member => {
    const profile = resolveProfile(member.role);
    const label = AGENT_LABELS[member.kind as AgentKind] ?? member.kind;
    const tag = member.kind === params.kind ? "（当前是你）" : `（需唤醒时写 @${member.kind}，普通提及直接写 ${label}）`;
    return `- ${member.kind}${tag} | 岗位：${profile.role} | 能力：${profile.capabilities} | 职责：${profile.responsibilities}`;
  });

  const teamContext = [
    "## Team Context",
    `- 项目目录：${params.workspacePath}`,
    `- 当前任务：${params.title}`,
    `- 群聊成员列表（共 ${params.members.length} 人）：`,
    ...memberLines,
    others.length === 0
      ? "- 协作边界提醒：当前群聊仅你一位成员，没有其他可协作的 Agent，请直接独立完成任务，不得臆造或 @ 其他成员。"
      : `- 可唤醒同事：${others.map(item => `@${item.kind}`).join("、")}（仅在确实需要对方继续执行时使用；向用户汇报或提及同事时请直接写名称，不要加 @）。`,
  ].join("\n");

  const additionalInstructions = customPrompt
    ? ["## Additional Instructions", "以下为用户针对你补充的额外工作要求（在不违背上述团队基础协议的前提下遵守）：", customPrompt].join("\n")
    : "";

  const parts = [teamProtocol, collaborationProtocol, agentIdentity, teamContext, ...(additionalInstructions ? [additionalInstructions] : [])];

  return {
    kind: params.kind,
    ...promptInjectionInfo(params.kind),
    prompt: parts.join("\n\n"),
    sections: {
      teamProtocol,
      collaborationProtocol,
      agentIdentity,
      teamContext,
      additionalInstructions,
    },
  };
}
