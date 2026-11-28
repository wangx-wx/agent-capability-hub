import { posix } from "node:path";
import { parse } from "yaml";
import { readGitHubSource, type SkillOptions } from "./github.js";

export interface DiscoveredSkill { repoRelativeDir: string; name: string; description: string }

export async function discoverGitHubSkills(url: string, options: SkillOptions = {}) {
  const github = await readGitHubSource(url, options);
  const skills: DiscoveredSkill[] = [];
  for (const entry of [...github.tree.filter((entry) => entry.path === "SKILL.md"), ...github.tree.filter((entry) => entry.path !== "SKILL.md")]) {
    if (entry.type !== "blob" || posix.basename(entry.path) !== "SKILL.md") continue;
    const text = await github.read(entry.path);
    const frontmatter = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
    const metadata = frontmatter ? parse(frontmatter) : null;
    if (typeof metadata?.name !== "string" || typeof metadata?.description !== "string") continue;
    skills.push({ repoRelativeDir: posix.dirname(entry.path), name: metadata.name, description: metadata.description });
    if (entry.path === "SKILL.md") break;
  }
  return { commitSha: github.commitSha, skills };
}
