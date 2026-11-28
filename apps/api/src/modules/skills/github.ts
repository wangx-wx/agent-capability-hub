import { parseGitHubSource } from "./source.js";
import { gitHubHttpError, SkillDiscoveryError } from "./errors.js";
import { budgetedSkillFetch, type SkillReadLimits } from "./network.js";

export interface SkillOptions {
  apiUrl?: string;
  rawUrl?: string;
  limits?: Partial<SkillReadLimits>;
}

export interface TreeEntry { path: string; type: string; sha: string; mode?: string }
interface Commit { sha: string; commit: { tree: { sha: string } } }
interface Tree { tree: TreeEntry[]; truncated?: boolean }
export interface SourceScope { ref: string | null; subpath: string | null }

export async function readGitHubSource(url: string, options: SkillOptions = {}, scope?: SourceScope, signal?: AbortSignal) {
  const source = parseGitHubSource(url);
  const repository = `${source.owner}/${source.repo}`;
  const api = options.apiUrl ?? "https://api.github.com";
  const raw = options.rawUrl ?? "https://raw.githubusercontent.com";
  const request = budgetedSkillFetch(options.limits, signal);
  const json = async <T>(path: string, optional = false): Promise<T | null> => {
    const response = await request(`${api}/repos/${repository}${path ? `/${path}` : ""}`, "rest");
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 404 && optional) return null;
      throw gitHubHttpError(response.status);
    }
    return response.json() as Promise<T>;
  };
  const info = (await json<{ default_branch: string; private: boolean }>(""))!;
  if (info.private) throw new SkillDiscoveryError("首期仅支持公开 GitHub 仓库", "private_repository", "error");
  const trees = new Map<string, Promise<Tree | null>>();
  const treeAt = (sha: string, recursive = false) => {
    const path = `git/trees/${sha}${recursive ? "?recursive=1" : ""}`;
    if (!trees.has(path)) trees.set(path, json<Tree>(path));
    return trees.get(path)!;
  };
  const locate = async (commit: Commit, subpath: string) => {
    let sha = commit.commit.tree.sha;
    for (const segment of subpath.split("/").filter(Boolean)) {
      const tree = (await treeAt(sha))!;
      const child = tree.tree.find((entry) => entry.path === segment && entry.type === "tree");
      if (!child) return null;
      sha = child.sha;
    }
    return sha;
  };
  const candidates = source.tail.length && !scope?.ref ? source.tail.map((_, index) => ({
    ref: source.tail.slice(0, index + 1).join("/"), subpath: source.tail.slice(index + 1).join("/"),
  })) : [{ ref: scope?.ref ?? info.default_branch, subpath: scope?.subpath ?? "" }];
  const matches: Array<{ commit: Commit; sha: string; ref: string; subpath: string }> = [];
  for (const candidate of candidates) {
    const commit = await json<Commit>(`commits/${encodeURIComponent(candidate.ref)}`, true);
    if (!commit) continue;
    if (!/^[a-f0-9]{40}$/i.test(commit.sha) || !commit.commit?.tree?.sha) throw new Error("GitHub 返回了无效提交信息");
    const sha = await locate(commit, candidate.subpath);
    if (sha) matches.push({ ...candidate, commit, sha });
  }
  if (!matches.length) throw new SkillDiscoveryError("GitHub ref 或目录不存在", "source_not_found", "error");
  if (matches.length > 1) throw new SkillDiscoveryError("请明确 GitHub ref 和目录，来源地址存在多种有效拆分", "ambiguous_source", "error");
  const match = matches[0];
  const completeTree = async (sha: string): Promise<TreeEntry[]> => {
    const recursive = (await treeAt(sha, true))!;
    if (!recursive.truncated) return recursive.tree;
    const direct = (await treeAt(sha))!;
    if (direct.truncated) throw new SkillDiscoveryError("GitHub 目录树不完整，无法完整枚举", "incomplete_tree");
    const entries = [...direct.tree];
    for (const entry of direct.tree) if (entry.type === "tree") {
      const nested = await completeTree(entry.sha);
      entries.push(...nested.map((child) => ({ ...child, path: `${entry.path}/${child.path}` })));
    }
    return entries;
  };
  const tree = await completeTree(match.sha);
  const read = async (path: string, optional = false) => {
    const response = await request(`${raw}/${repository}/${match.commit.sha}/${path.split("/").map(encodeURIComponent).join("/")}`, "raw");
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 404 && optional) return null;
      throw gitHubHttpError(response.status, true);
    }
    return response.text();
  };
  const ref = /^[a-f0-9]{7,39}$/i.test(match.ref) && match.commit.sha.toLowerCase().startsWith(match.ref.toLowerCase()) ? match.commit.sha : match.ref;
  return { commitSha: match.commit.sha, ref: source.tail.length || scope?.ref ? ref : null, subpath: match.subpath || null,
    searchRoot: match.subpath || ".", tree: tree.map((entry) => ({ ...entry, path: posixPath(match.subpath, entry.path) })), read };
}

function posixPath(base: string, path: string) { return base ? `${base}/${path}` : path; }
