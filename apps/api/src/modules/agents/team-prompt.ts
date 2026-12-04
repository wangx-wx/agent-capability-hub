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
  "- 你是本群聊的团队成员；岗位决定工作重心，不限制你的工程能力。",
  "- `@+成员名` 表示邀请对方回复并执行；如果只是提及同事（如汇报、总结、致谢），无需加 `@`。",
  "- 协作主线仅保留用户消息与各成员的最终回复（不含思考过程与工具日志）。",
  "- 仅可邀请下方「Team Context」中的群内成员，禁止 @ 群外成员。",
].join("\n");

export const DEFAULT_COLLABORATION_PROTOCOL = [
  "## Collaboration Protocol",
  "- 按需独立完成或邀请同事协作，建议每次只 @ 一位最合适的同事；直接向用户交付结论时无需 @ 任何同事。",
  "- 邀请同事协作或交接时，简明说明：背景、具体任务、已有成果、参考路径/约束、验收标准。",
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
    `- 成员：${params.kind}（${cliName}） | 岗位：${selfProfile.role}`,
    `- 职责：${selfProfile.responsibilities}`,
  ].join("\n");

  const memberLines = params.members.map(member => {
    const profile = resolveProfile(member.role);
    const label = AGENT_LABELS[member.kind as AgentKind] ?? member.kind;
    const tag = member.kind === params.kind ? "（你）" : `（${label}）`;
    return `- ${member.kind}${tag} | ${profile.role}`;
  });

  const teamContext = [
    "## Team Context",
    `- 项目目录：${params.workspacePath}`,
    `- 当前任务：${params.title}`,
    `- 群成员（共 ${params.members.length} 人）：`,
    ...memberLines,
    others.length === 0
      ? "- 当前仅你一位成员，请直接独立完成，不要 @ 其他成员。"
      : `- 邀请回复：${others.map(item => `@${item.kind}`).join("、")}（仅提及无需 @）。`,
  ].join("\n");

  const additionalInstructions = customPrompt
    ? ["## Additional Instructions", customPrompt].join("\n")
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
