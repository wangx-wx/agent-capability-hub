import { parseGitHubSource } from "./source.js";

export interface SkillOptions {
  apiUrl?: string;
  rawUrl?: string;
}

export interface TreeEntry { path: string; type: string; sha: string; mode?: string }

export async function readGitHubSource(url: string, options: SkillOptions = {}) {
  const source = parseGitHubSource(url);
  const repository = `${source.owner}/${source.repo}`;
  const api = options.apiUrl ?? "https://api.github.com";
  const raw = options.rawUrl ?? "https://raw.githubusercontent.com";
  const json = async (path: string) => {
    const response = await fetch(`${api}/repos/${repository}${path ? `/${path}` : ""}`, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error(`GitHub 读取失败（${response.status}）`);
    return response.json();
  };
  const info = await json("");
  const commit = await json(`commits/${encodeURIComponent(source.tail[0] ?? info.default_branch)}`);
  const tree = await json(`git/trees/${commit.commit.tree.sha}?recursive=1`);
  const read = async (path: string) => {
    const response = await fetch(`${raw}/${repository}/${commit.sha}/${path.split("/").map(encodeURIComponent).join("/")}`);
    if (!response.ok) throw new Error(`Skill 文件读取失败（${response.status}）：${path}`);
    return response.text();
  };
  return { commitSha: commit.sha as string, tree: tree.tree as TreeEntry[], read };
}
