import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startAgent, type AgentKind } from "../../apps/api/src/modules/agents/session.js";

const records: unknown[] = [];
for (const kind of (process.argv.slice(2).length ? process.argv.slice(2) : ["codex", "claude", "pi", "antigravity"]) as AgentKind[]) {
  const cwd = mkdtempSync(fileURLToPath(new URL("./write-workspace-", import.meta.url)));
  let session;
  try {
    session = await startAgent(kind, cwd, { mode: "workspace_write", runTimeoutMs: 300_000, idleTimeoutMs: 180_000 });
    const events: unknown[] = [];
    const output = await session.run('已授权你在当前工作区创建 delivery.md，文件唯一内容为 TEAM-WRITE-843 换行。请用文件写入工具实际创建，不只是给出建议。不要读其他目录，不要运行终端命令。完成后仅输出 {"action":"report","status":"completed","summary":"文件已写入","questions":[],"uncertainties":[]}。', undefined, event => events.push(event));
    const file = readFileSync(`${cwd}/delivery.md`, "utf8");
    const success = file.trim() === "TEAM-WRITE-843";
    records.push({ kind, success, output, file, events }); console.log(`${kind}: ${success ? "written" : "wrong-content"}`);
    if (!success) process.exitCode = 1;
  } catch (error) { records.push({ kind, success: false, error: String(error) }); console.log(`${kind}: ${String(error)}`); process.exitCode = 1; }
  finally { await session?.close(); rmSync(cwd, { recursive: true, force: true }); }
}
writeFileSync(new URL("live-write-codex-ready.json", import.meta.url), JSON.stringify(records, null, 2) + "\n");
