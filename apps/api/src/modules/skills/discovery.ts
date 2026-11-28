import { posix } from "node:path";
import { readGitHubSource, type SkillOptions, type SourceScope } from "./github.js";
import { parseSkillMetadata } from "./metadata.js";
import { AGENT_SKILL_DIRECTORIES } from "./agents.js";
import { SkillDiscoveryError } from "./errors.js";

export interface DiscoveredSkill { repoRelativeDir: string; name: string; description: string }

export async function discoverGitHubSkills(url: string, options: SkillOptions = {}, scope?: SourceScope, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new SkillDiscoveryError("Skills 解析任务超过全局截止时间", "timeout")), options.limits?.timeoutMs ?? 20_000);
  const signal = externalSignal ? AbortSignal.any([externalSignal, controller.signal]) : controller.signal;
  try { return await discoverSource(url, options, scope, signal); }
  finally { clearTimeout(timer); }
}

async function discoverSource(url: string, options: SkillOptions, scope: SourceScope | undefined, signal: AbortSignal) {
  const github = await readGitHubSource(url, options, scope, signal);
  const skills: DiscoveredSkill[] = [];
  const warnings: string[] = [];
  const excluded = Object.create(null) as Record<string, string>;
  const files = new Set(github.tree.filter((entry) => entry.type === "blob").map((entry) => entry.path));
  const parsed = new Set<string>();
  const names = new Set<string>();
  const skip = new Set([".git", "node_modules", "dist", "build", "__pycache__"]);
  const jsonFile = async (path: string, probe = false) => {
    if (!files.has(path) && !probe) return null;
    const text = await github.read(path, probe);
    if (text === null) return null;
    try { return JSON.parse(text); }
    catch { warnings.push(`${path}: JSON 清单无效，已忽略`); return null; }
  };
  const lock = await jsonFile("skills-lock.json", Boolean(github.subpath));
  const normalizeName = (name: string) => name.toLowerCase().replace(/[\s_]+/g, "-");
  const locked = new Set<string>((lock && [1, 2].includes(lock.version) && lock.skills && typeof lock.skills === "object" && !Array.isArray(lock.skills)
    ? Object.keys(lock.skills) : []).map(normalizeName));
  const children = (dir: string) => github.tree.filter((entry) => entry.type === "tree" && posix.dirname(entry.path) === dir)
    .map((entry) => entry.path).sort((left, right) => Buffer.compare(Buffer.from(left), Buffer.from(right)));
  const trySkill = async (dir: string): Promise<boolean> => {
    const path = posix.join(dir, "SKILL.md");
    if (!files.has(path)) return false;
    if (parsed.has(path)) return true;
    parsed.add(path);
    const text = (await github.read(path))!;
    let metadata;
    try { metadata = parseSkillMetadata(text); }
    catch (error) { warnings.push(`${path}: ${error instanceof Error ? error.message : "元数据无效"}`); excluded[dir] = "invalid_metadata"; return true; }
    if (!metadata) excluded[dir] = "internal";
    else if (names.has(metadata.name)) excluded[dir] = "duplicate_name";
    if (metadata && !names.has(metadata.name)) {
      const agentPath = AGENT_SKILL_DIRECTORIES.some((path) => dir === path || dir.startsWith(`${path}/`));
      if (agentPath && (locked.has(normalizeName(metadata.name)) || locked.has(normalizeName(posix.basename(dir))))) { excluded[dir] = "installed_dependency"; return true; }
      skills.push({ repoRelativeDir: dir, ...metadata }); names.add(metadata.name);
    }
    return true;
  };
  const result = () => ({ commitSha: github.commitSha, ref: github.ref, subpath: github.subpath, skills, warnings, excluded,
    directories: [github.searchRoot, ...github.tree.filter((entry) => entry.type === "tree").map((entry) => entry.path)] });
  await trySkill(github.searchRoot);
  if (skills.length) return result();
  const walk = async (dir: string, maxDepth: number, depth = 1): Promise<void> => {
    for (const child of children(dir)) {
      if (skip.has(posix.basename(child))) continue;
      const found = await trySkill(child);
      if (!found && depth < maxDepth) await walk(child, maxDepth, depth + 1);
    }
  };
  const containers: Array<[string, number]> = [[".", 1], ["skills", 3], ["skills/.curated", 3], ["skills/.experimental", 3], ["skills/.system", 3],
    ...AGENT_SKILL_DIRECTORIES.map((dir): [string, number] => [dir, 3])];
  const relativePath = (value: unknown) => typeof value === "string" && value.startsWith("./") && !value.includes("\\") &&
    !posix.normalize(value).startsWith("../") && posix.normalize(value) !== "..";
  const custom = await jsonFile(posix.join(github.searchRoot, "skills.sh.json"));
  if (Array.isArray(custom?.paths)) for (const path of custom.paths) {
    if (relativePath(path) && posix.normalize(path) !== ".") containers.push([posix.normalize(path).replace(/\/+$/, ""), 3]);
  }
  const pluginContainers = (base: string, skillPaths: unknown) => {
    if (base === ".." || base.startsWith("../") || posix.isAbsolute(base)) return;
    if (Array.isArray(skillPaths)) for (const path of skillPaths) {
      if (!relativePath(path)) continue;
      const parent = posix.dirname(posix.join(base, path));
      if (parent !== ".." && !parent.startsWith("../")) containers.push([parent, 1]);
    }
    containers.push([posix.join(base, "skills"), 1]);
  };
  const marketplace = await jsonFile(posix.join(github.searchRoot, ".claude-plugin/marketplace.json"));
  const pluginRoot = marketplace?.metadata?.pluginRoot;
  if (pluginRoot === undefined || relativePath(pluginRoot)) for (const plugin of Array.isArray(marketplace?.plugins) ? marketplace.plugins : []) {
    if (plugin.source !== undefined && !relativePath(plugin.source)) continue;
    pluginContainers(posix.join(pluginRoot ?? ".", plugin.source ?? "."), plugin.skills);
  }
  const plugin = await jsonFile(posix.join(github.searchRoot, ".claude-plugin/plugin.json"));
  if (plugin) pluginContainers(".", plugin.skills);
  for (const [dir, depth] of containers) {
    await walk(posix.join(github.searchRoot, dir), depth);
  }
  const fallback = async (dir: string, depth = 0): Promise<void> => {
    await trySkill(dir);
    if (depth === 5) return;
    for (const child of children(dir)) if (!skip.has(posix.basename(child))) await fallback(child, depth + 1);
  };
  if (!skills.length) await fallback(github.searchRoot);
  return result();
}
