import { SKILL_AGENTS } from "./agents.js";
import { parseGitHubSource } from "./source.js";

export function skillInstallCommand(skill: { sourceUrl: string; ref: string | null; repoRelativeDir: string; name: string }, agent?: unknown) {
  if (agent !== undefined && (typeof agent !== "string" || !SKILL_AGENTS.includes(agent))) throw new Error("请选择支持的 Agent");
  const { owner, repo } = parseGitHubSource(skill.sourceUrl);
  const directory = skill.repoRelativeDir === "." ? "" : `/${skill.repoRelativeDir}`;
  if (directory.includes("#")) throw new Error("当前 Skills CLI 无法可靠表达含 # 的目录，请选择其他来源路径");
  const github = `https://github.com/${owner}/${repo}`;
  const shorthand = (!skill.ref && directory !== "") || Boolean(skill.ref?.includes("/"));
  const source = shorthand ? `${owner}/${repo}${directory}${skill.ref ? `#${encodeURIComponent(skill.ref)}` : ""}`
    : skill.ref ? `${github}/tree/${skill.ref}${directory}` : github;
  const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;
  return `${shorthand ? "GH_HOST=github.com " : ""}npx skills@latest add ${quote(source)} --skill=${quote(skill.name)}${agent ? ` -a ${quote(agent as string)}` : ""}`;
}
