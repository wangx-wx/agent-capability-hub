export interface PromptMember {
  kind: string;
  role: string;
  prompt?: string;
}

export interface MainlineMessage {
  sender: string;
  text: string;
  recipient?: string | null;
}

const stripCode = (text: string) => text
  .replace(/```[\s\S]*?```/g, " ")
  .replace(/`[^`\n]*`/g, " ");

export function parseMentions(text: string, members: readonly string[], selfKind?: string): string[] {
  const allowed = new Set(members.map(value => value.toLowerCase()));
  const self = selfKind?.toLowerCase();
  const cleaned = stripCode(text);
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = /(?:^|[\s，。！？；：、（）【】《》“”‘’([{"'<>])@([a-z][a-z0-9_-]*)(?=$|[^a-z0-9_.-])/gi;
  for (const match of cleaned.matchAll(regex)) {
    const candidate = match[1].toLowerCase();
    if (!allowed.has(candidate) || candidate === self || seen.has(candidate)) continue;
    seen.add(candidate);
    found.push(candidate);
  }
  return found;
}

export function defaultMemberPrompt(
  kind: string,
  role: string,
  isHost: boolean,
  members: readonly PromptMember[],
  collaborationMode: string,
): string {
  const others = members.filter(member => member.kind !== kind).map(member => `@${member.kind}${member.role ? `（${member.role}）` : ""}`);
  const roleLine = role ? `你的角色：${role}。` : "";
  if (!others.length) {
    return `${roleLine}你可以直接用自然语言回复并在当前项目目录中完成任务。`.trim();
  }
  const relayHint = collaborationMode === "direct"
    ? `如需其他成员继续推进，请在回复中用 @成员名 点名并说明要他做什么（同一时间建议只 @ 一位成员）；若已可收尾，直接给出结果即可。`
    : isHost
      ? `你可以直接完成任务，也可以在回复中用 @成员名 邀请成员协作（同一时间建议只 @ 一位成员）；若无需其他人，直接给出最终结果即可。`
      : `请聚焦完成分配给你的部分并给出清晰结果；如需交给其他成员，请在回复中用 @成员名 说明（同一时间建议只 @ 一位成员），否则完成后会自动回到主理人汇总。`;
  return `${roleLine}协作成员：${others.join("、")}。${relayHint}`.trim();
}

export interface BuildPromptParams {
  workspacePath: string;
  title: string;
  goal: string;
  background: string;
  kind: string;
  isHost: boolean;
  collaborationMode: string;
  memberPrompt: string;
  members: readonly PromptMember[];
  resumed: boolean;
  triggerMessage?: MainlineMessage;
  userMessages: readonly MainlineMessage[];
  fallbackHistory?: readonly MainlineMessage[];
}

export function buildAgentPrompt(params: BuildPromptParams): string {
  const sections: string[] = [];
  if (!params.resumed) {
    const member = params.members.find(item => item.kind === params.kind);
    const guide = params.memberPrompt.trim()
      || defaultMemberPrompt(params.kind, member?.role ?? "", params.isHost, params.members, params.collaborationMode);
    if (guide) sections.push(guide);
    sections.push(`项目目录：${params.workspacePath}`);
    sections.push(`任务：${params.title}\n目标：${params.goal}${params.background ? `\n背景与约束：${params.background}` : ""}`);
    if (params.members.length > 1) {
      sections.push(`当前协作团队：${params.members.map(item => `@${item.kind}${item.role ? `（${item.role}）` : ""}`).join("，")}`);
    }
    if (params.fallbackHistory?.length) {
      sections.push(`最近主线记录：\n${params.fallbackHistory.map(msg => `[${msg.sender === "user" ? "用户" : `@${msg.sender}`}] ${msg.text}`).join("\n\n")}`);
    }
  }
  if (params.triggerMessage) {
    const label = params.triggerMessage.sender === "user" ? "用户消息" : `来自 @${params.triggerMessage.sender} 的协作消息`;
    sections.push(`${label}：\n${params.triggerMessage.text}`);
  }
  const extraUsers = params.userMessages.filter(msg => msg !== params.triggerMessage);
  if (extraUsers.length) {
    sections.push(`用户补充消息：\n${extraUsers.map(msg => msg.text).join("\n\n")}`);
  }
  return sections.join("\n\n");
}
