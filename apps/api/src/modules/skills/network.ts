import { SkillDiscoveryError } from "./errors.js";

export interface SkillReadLimits {
  restRequests: number;
  rawRequests: number;
  fileBytes: number;
  timeoutMs: number;
}

export function budgetedSkillFetch(limits: Partial<SkillReadLimits> = {}, signal?: AbortSignal) {
  const budgets = { rest: limits.restRequests ?? 10, raw: limits.rawRequests ?? 100 };
  const counts = { rest: 0, raw: 0 };
  const fileBytes = limits.fileBytes ?? 256 * 1024;
  return async (url: string, kind: "rest" | "raw"): Promise<Response> => {
    if (counts[kind] >= budgets[kind]) throw new SkillDiscoveryError("GitHub 解析请求数超过预算", `${kind}_budget`);
    counts[kind]++;
    const response = await fetch(url, { signal, redirect: "error", headers: { Accept: kind === "rest" ? "application/vnd.github+json" : "text/plain" } });
    if (kind !== "raw" || !response.ok || !response.body) return response;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > fileBytes) {
          await reader.cancel();
          throw new SkillDiscoveryError("Skill 文件超过 256 KiB 或当前读取预算", "file_too_large");
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    return new Response(new Uint8Array(Buffer.concat(chunks)), { status: response.status, headers: response.headers });
  };
}
