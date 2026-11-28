export interface GitHubSource {
  owner: string;
  repo: string;
  tail: string[];
}

export function parseGitHubSource(input: unknown): GitHubSource {
  if (typeof input !== "string" || /[\\\x00-\x20]/.test(input)) throw new Error("请输入公开 GitHub 仓库或目录的 HTTPS 地址");
  const rawPath = input.match(/^https:\/\/github\.com\/(.+)$/i)?.[1];
  if (!rawPath || /[?#]/.test(rawPath)) throw new Error("仅支持公开 github.com 仓库或目录地址");
  const decoded = rawPath.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
  if (decoded.some((part) => part.split(/[\/\\]/).some((segment) => segment === "." || segment === "..") || /[\\\x00-\x1f\x7f]/.test(part))) {
    throw new Error("GitHub 来源路径不能包含路径穿越或控制字符");
  }
  const url = new URL(input);
  const [owner, rawRepo, marker, ...tail] = decoded;
  const repo = rawRepo?.replace(/\.git$/, "");
  if (url.hostname !== "github.com" || url.username || url.password || !owner || !repo ||
      !/^[A-Za-z0-9-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(repo) ||
      (marker !== undefined && (marker !== "tree" || !tail.length))) {
    throw new Error("GitHub 来源地址格式无效");
  }
  return { owner, repo, tail };
}
