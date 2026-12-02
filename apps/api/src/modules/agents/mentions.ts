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

const BOUNDARY = String.raw`(?:^|[\s，。！？；：、（）【】《》“”‘’([{"'<>])`;

export function parseMentions(text: string, members: readonly string[], selfKind?: string): string[] {
  const allowed = new Set(members.map(value => value.toLowerCase()));
  const self = selfKind?.toLowerCase();
  const cleaned = stripCode(text);
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(`${BOUNDARY}@([a-z][a-z0-9_-]*)(?=$|[^a-z0-9_.-])`, "gi");
  for (const match of cleaned.matchAll(regex)) {
    const candidate = match[1].toLowerCase();
    if (!allowed.has(candidate) || candidate === self || seen.has(candidate)) continue;
    seen.add(candidate);
    found.push(candidate);
  }
  return found;
}

export function stripMentionsForAgent(text: string, members: readonly string[]): string {
  const allowed = new Set(members.map(value => value.toLowerCase()));
  if (!allowed.size) return text.trim();
  const parts = text.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  const inlineRegex = new RegExp(`(${BOUNDARY})@([a-z][a-z0-9_-]*)(?=$|[^a-z0-9_.-])`, "gi");
  let leadingHandled = false;
  const cleaned = parts.map((part, index) => {
    if (index % 2 === 1) return part;
    let current = part;
    if (!leadingHandled) {
      leadingHandled = true;
      current = current.replace(/^\s*@([a-z][a-z0-9_-]*)(?=$|[^a-z0-9_.-])[\s,，:：]*/i, (match, name: string) => (
        allowed.has(name.toLowerCase()) ? "" : match
      ));
    }
    return current.replace(inlineRegex, (match, prefix: string, name: string) => (
      allowed.has(name.toLowerCase()) ? `${prefix}${name}` : match
    ));
  }).join("").trim();
  return cleaned || text.trim();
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
  const groupNote = "你们在一个共享工作群聊中协作，协作主线只保留各成员的最终回复（不含思考和工具过程），被 @ 时可以看到群聊记录。";
  const relayHint = collaborationMode === "direct"
    ? "需要其他成员回答或继续推进时，直接在回复中用 @成员名 点名并说明要他做什么（建议同一时间只 @ 一位成员）；若已可收尾，直接给出结果即可。"
    : isHost
      ? "你可以直接完成任务，需要其他成员回答或协作时直接在回复中用 @成员名 点名（建议同一时间只 @ 一位成员）；若无需其他人，直接给出最终结果即可。"
      : "请聚焦完成分配给你的部分并给出清晰结果；需要其他成员回答或接力时直接在回复中用 @成员名 点名（建议同一时间只 @ 一位成员），否则完成后会自动回到主理人汇总。";
  return `${roleLine}${groupNote}协作成员：${others.join("、")}。${relayHint}`.trim();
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
  isIncremental?: boolean;
  groupMessages: readonly MainlineMessage[];
}

export function buildAgentPrompt(params: BuildPromptParams): string {
  const sections: string[] = [];
  const memberKinds = params.members.map(item => item.kind);
  if (!params.resumed) {
    const member = params.members.find(item => item.kind === params.kind);
    const guide = params.memberPrompt.trim()
      || defaultMemberPrompt(params.kind, member?.role ?? "", params.isHost, params.members, params.collaborationMode);
    if (guide) sections.push(guide);
    sections.push(`项目目录：${params.workspacePath}`);
    const taskLines = [`任务：${params.title}`];
    if (params.goal.trim()) taskLines.push(`目标：${params.goal.trim()}`);
    if (params.background.trim()) taskLines.push(`背景与约束：${params.background.trim()}`);
    sections.push(taskLines.join("\n"));
    if (params.members.length > 1) {
      sections.push(`当前协作团队：${params.members.map(item => `@${item.kind}${item.role ? `（${item.role}）` : ""}`).join("，")}`);
    }
  }
  if (params.groupMessages.length) {
    const heading = params.isIncremental ? "最新群聊消息：" : "协作主线群聊记录：";
    const lines = params.groupMessages.map(msg => {
      const label = msg.sender === "user" ? "[用户]" : `[${msg.sender}]`;
      return `${label}: ${stripMentionsForAgent(msg.text, memberKinds)}`;
    });
    sections.push(`${heading}\n${lines.join("\n\n")}`);
  }
  return sections.join("\n\n");
}
