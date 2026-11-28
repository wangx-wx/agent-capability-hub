import type { BadgeTone } from "../components/ui";
import type { SkillSource } from "../types/skills";

/** Extract `owner/repo` display label from a GitHub URL, falling back to the raw URL. */
export function formatRepoLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0]}/${segments[1].replace(/\.git$/i, "")}`;
    }
    return parsed.hostname + parsed.pathname;
  } catch {
    return url;
  }
}

export const skillSourceStatusMeta: Record<
  SkillSource["status"],
  { label: string; tone: BadgeTone }
> = {
  pending: { label: "待解析", tone: "info" },
  ready: { label: "解析完成", tone: "ok" },
  error: { label: "解析失败", tone: "err" },
  incomplete: { label: "解析不完整", tone: "warn" },
};
