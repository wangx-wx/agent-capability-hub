import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonProcess } from "../../apps/api/src/modules/agents/process.js";
const cwd = mkdtempSync(join(tmpdir(), "ach-agy-permission-"));
const process = new JsonProcess({ executable: "agy", args: ["acp", "--stdio"] }, cwd, 90_000, 4 * 1024 * 1024, true);
const records: unknown[] = [];
process.on("record", record => {
  if (record.method === "session/request_permission") {
    const value = { method: record.method, toolCall: record.params.toolCall, options: record.params.options };
    records.push(value); console.log(JSON.stringify(value));
    process.send({ jsonrpc: "2.0", id: record.id, result: { outcome: { outcome: "cancelled" } } });
  }
});
try {
  await process.request("initialize", { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false } });
  const result = await process.request("session/new", { cwd, mcpServers: [] });
  console.log(JSON.stringify({ modes: result.modes }));
  await process.request("session/set_mode", { sessionId: result.sessionId, modeId: "default" });
  await process.request("session/prompt", { sessionId: result.sessionId, prompt: [{ type: "text", text: "请在当前工作区创建 delivery.md，内容为 TEAM-AGY。不要调用终端工具。" }] }, true, 180_000);
} catch (error) { console.log(String(error)); }
finally { await process.close(); rmSync(cwd, { recursive: true, force: true }); writeFileSync(new URL("antigravity-permission-observed.json", import.meta.url), JSON.stringify(records, null, 2) + "\n"); }
