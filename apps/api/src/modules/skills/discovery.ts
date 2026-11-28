import { posix } from "node:path";
import { readGitHubSource, type SkillOptions } from "./github.js";
import { parseSkillMetadata } from "./metadata.js";

export interface DiscoveredSkill { repoRelativeDir: string; name: string; description: string }

export async function discoverGitHubSkills(url: string, options: SkillOptions = {}) {
  const github = await readGitHubSource(url, options);
  const skills: DiscoveredSkill[] = [];
  const warnings: string[] = [];
  for (const entry of [...github.tree.filter((entry) => entry.path === "SKILL.md"), ...github.tree.filter((entry) => entry.path !== "SKILL.md")]) {
    if (entry.type !== "blob" || posix.basename(entry.path) !== "SKILL.md") continue;
    const text = await github.read(entry.path);
    let metadata;
    try { metadata = parseSkillMetadata(text); }
    catch (error) { warnings.push(`${entry.path}: ${error instanceof Error ? error.message : "元数据无效"}`); continue; }
    if (!metadata) continue;
    skills.push({ repoRelativeDir: posix.dirname(entry.path), name: metadata.name, description: metadata.description });
    if (entry.path === "SKILL.md") break;
  }
  return { commitSha: github.commitSha, skills, warnings };
}
