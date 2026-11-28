import { createServer } from "node:http";
import { once } from "node:events";
import { createHash } from "node:crypto";

export const commitA = "a".repeat(40);
export const commitB = "b".repeat(40);
export const skillMarkdown = (name: string, description = name, extra = "") => `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(description)}\n${extra}---\n`;

export async function startGitHubSource(initialFiles: Record<string, string> = {}) {
  const commits = new Map<string, Record<string, string>>([[commitA, initialFiles]]);
  const refs = new Map<string, string>([["main", commitA]]);
  const failures = new Map<string, number>();
  const requests: string[] = [];
  const trees = new Map<string, { commit: string; path: string }>();
  let truncated = false;
  let delayMs = 0;
  let aborted = 0;
  const treeSha = (commit: string, path: string) => {
    const sha = createHash("sha1").update(`${commit}:${path}`).digest("hex");
    trees.set(sha, { commit, path });
    return sha;
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://localhost");
    const path = decodeURIComponent(url.pathname);
    requests.push(path + url.search);
    response.once("close", () => { if (!response.writableEnded) aborted++; });
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (response.destroyed) return;
    const send = (status: number, value: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(value));
    };
    const failure = failures.get(path);
    if (failure) { send(failure, { message: "fixture failure" }); return; }
    if (path === "/api/repos/example/workflows") { send(200, { default_branch: "main", private: false }); return; }
    const ref = path.match(/^\/api\/repos\/example\/workflows\/commits\/(.+)$/)?.[1];
    if (ref) {
      const commit = refs.get(ref) ?? (commits.has(ref) ? ref : undefined);
      send(commit ? 200 : 404, commit ? { sha: commit, commit: { tree: { sha: treeSha(commit, "") } } } : { message: "Not Found" }); return;
    }
    const sha = path.match(/^\/api\/repos\/example\/workflows\/git\/trees\/(.+)$/)?.[1];
    if (sha) {
      const root = trees.get(sha);
      if (!root) { send(404, { message: "Not Found" }); return; }
      const entries = new Map<string, { path: string; type: string; sha: string; mode: string }>();
      for (const file of Object.keys(commits.get(root.commit)!)) {
        if (root.path && !file.startsWith(root.path + "/")) continue;
        const relative = root.path ? file.slice(root.path.length + 1) : file;
        const parts = relative.split("/");
        for (let index = 1; index <= parts.length; index++) {
          const itemPath = parts.slice(0, index).join("/");
          const isTree = index < parts.length;
          if (!url.searchParams.has("recursive") && index > 1) continue;
          entries.set(itemPath, { path: itemPath, type: isTree ? "tree" : "blob", mode: isTree ? "040000" : "100644",
            sha: isTree ? treeSha(root.commit, [root.path, itemPath].filter(Boolean).join("/")) : "f".repeat(40) });
        }
      }
      const limited = truncated && url.searchParams.has("recursive");
      send(200, { sha, tree: [...entries.values()].slice(0, limited ? 1 : undefined), truncated: limited }); return;
    }
    const raw = path.match(/^\/raw\/example\/workflows\/([^/]+)\/(.+)$/);
    if (raw) {
      const content = commits.get(raw[1])?.[raw[2]];
      response.writeHead(content === undefined ? 404 : 200, { "Content-Type": "text/plain" }); response.end(content ?? "Not Found"); return;
    }
    send(404, { message: "Not Found" });
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP listener");
  const origin = `http://127.0.0.1:${address.port}`;
  return { apiUrl: `${origin}/api`, rawUrl: `${origin}/raw`, commits, refs, failures, requests,
    set truncated(value: boolean) { truncated = value; }, set delayMs(value: number) { delayMs = value; },
    get aborted() { return aborted; },
    async close() { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); },
  };
}
