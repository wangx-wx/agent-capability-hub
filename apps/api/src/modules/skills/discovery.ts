import { posix } from "node:path";
import { readGitHubSource, type SkillOptions } from "./github.js";
import { parseSkillMetadata } from "./metadata.js";

export interface DiscoveredSkill { repoRelativeDir: string; name: string; description: string }

export async function discoverGitHubSkills(url: string, options: SkillOptions = {}) {
  const github = await readGitHubSource(url, options);
  const skills: DiscoveredSkill[] = [];
  const warnings: string[] = [];
  const files = new Set(github.tree.filter((entry) => entry.type === "blob").map((entry) => entry.path));
  const parsed = new Set<string>();
  const names = new Set<string>();
  const skip = new Set([".git", "node_modules", "dist", "build", "__pycache__"]);
  const children = (dir: string) => github.tree.filter((entry) => entry.type === "tree" && posix.dirname(entry.path) === dir)
    .map((entry) => entry.path).sort((left, right) => Buffer.compare(Buffer.from(left), Buffer.from(right)));
  const trySkill = async (dir: string): Promise<boolean> => {
    const path = posix.join(dir, "SKILL.md");
    if (!files.has(path)) return false;
    if (parsed.has(path)) return true;
    parsed.add(path);
    const text = await github.read(path);
    let metadata;
    try { metadata = parseSkillMetadata(text); }
    catch (error) { warnings.push(`${path}: ${error instanceof Error ? error.message : "元数据无效"}`); return true; }
    if (metadata && !names.has(metadata.name)) {
      skills.push({ repoRelativeDir: dir, ...metadata }); names.add(metadata.name);
    }
    return true;
  };
  await trySkill(".");
  if (skills.length) return { commitSha: github.commitSha, skills, warnings };
  const walk = async (dir: string, maxDepth: number, depth = 1): Promise<void> => {
    for (const child of children(dir)) {
      if (skip.has(posix.basename(child))) continue;
      const found = await trySkill(child);
      if (!found && depth < maxDepth) await walk(child, maxDepth, depth + 1);
    }
  };
  for (const [dir, depth] of [[".", 1], ["skills", 3], ["skills/.curated", 3], ["skills/.experimental", 3], ["skills/.system", 3]] as const) {
    await walk(dir, depth);
  }
  const fallback = async (dir: string, depth = 0): Promise<void> => {
    await trySkill(dir);
    if (depth === 5) return;
    for (const child of children(dir)) if (!skip.has(posix.basename(child))) await fallback(child, depth + 1);
  };
  if (!skills.length) await fallback(".");
  return { commitSha: github.commitSha, skills, warnings };
}
