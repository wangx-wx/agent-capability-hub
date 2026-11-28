export class SkillDiscoveryError extends Error {
  constructor(message: string, public readonly code: string, public readonly state: "error" | "incomplete" = "incomplete") { super(message); }
}

export function gitHubHttpError(status: number, file = false) {
  if (status === 403 || status === 429) return new SkillDiscoveryError(`GitHub 请求限流或不可用（${status}），请稍后刷新`, "rate_limited");
  return new SkillDiscoveryError(`${file ? "Skill 文件" : "GitHub"}读取失败（${status}）`, file ? "file_read_failed" : "github_read_failed", status === 404 && !file ? "error" : "incomplete");
}
