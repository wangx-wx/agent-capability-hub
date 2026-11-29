export class ActionError extends Error {}
type Report = { action: "report"; status: "completed" | "blocked"; summary: string; questions: string[]; uncertainties: string[] };
type Dispatch = { action: "dispatch"; plan: string; assignments: Array<{ agent: string; task: string; mode: "readonly" | "workspace_write" }> };
type Finish = { action: "finish"; result: string; questions: string[]; uncertainties: string[] };
export type TeamAction = (Report | Dispatch | Finish | { action: "ask_user"; question: string }) & { handledInputs?: string[] };
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim() && Buffer.byteLength(value) <= 32768;
const issues = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 30 && value.every(text);

export function parseAction(output: string, role: string, members: string[], host: string, mode: string, reports: Report[]): TeamAction {
  let action: any;
  try { action = JSON.parse(output.trim().replace(/^```json\s*\n?/, "").replace(/\n?```$/, "")); }
  catch { throw new ActionError("请输出唯一有效 JSON 动作，不要附加其他文本"); }
  if (!action || typeof action !== "object" || Array.isArray(action)) throw new ActionError("JSON 动作必须是对象");
  if (action.handledInputs !== undefined && !issues(action.handledInputs)) throw new ActionError("handledInputs 必须是已处理输入 ID 数组");
  if (role === "worker") {
    if (action.action !== "report" || !["completed", "blocked"].includes(action.status) || !text(action.summary) || !issues(action.questions) || !issues(action.uncertainties)) throw new ActionError("成员必须返回 report、status、summary、questions、uncertainties");
    return action;
  }
  if (action.action === "dispatch" && text(action.plan) && Array.isArray(action.assignments) && action.assignments.length > 0 && action.assignments.length <= 3
    && new Set(action.assignments.map((value: any) => value?.agent)).size === action.assignments.length
    && action.assignments.every((value: any) => value && members.includes(value.agent) && value.agent !== host && text(value.task)
      && ["readonly", "workspace_write"].includes(value.mode) && (value.mode !== "workspace_write" || mode === "workspace_write"))) return action;
  if (action.action === "ask_user" && text(action.question)) return action;
  if (action.action === "finish" && text(action.result) && issues(action.questions) && issues(action.uncertainties)
    && !action.questions.length && !action.uncertainties.length && reports.length && reports.every(value => value.status === "completed" && !value.questions.length && !value.uncertainties.length)) return action;
  throw new ActionError("JSON 动作无效：仅可派工给选中成员，权限不可扩大；未获得成员确认或尚有未决问题不能 finish，请 dispatch 或 ask_user");
}
