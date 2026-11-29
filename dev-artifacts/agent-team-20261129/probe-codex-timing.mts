import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonProcess } from "../../apps/api/src/modules/agents/process.js";
const cwd = new URL("./", import.meta.url).pathname;
const process = new JsonProcess({ executable: "codex", args: ["app-server", "--listen", "stdio://"] }, cwd, 30_000, 4 * 1024 * 1024);
const records: unknown[] = [];
const begin = Date.now();
process.on("record", record => {
  const value = { elapsedMs: Date.now() - begin, method: record.method, id: record.id, paramsKeys: Object.keys(record.params ?? {}), itemType: record.params?.item?.type,
    error: record.params?.error?.message ?? record.error?.message, deltaBytes: record.params?.delta?.length };
  records.push(value); console.log(JSON.stringify(value));
});
try {
  await process.request("initialize", { clientInfo: { name: "agent_capability_hub", version: "0.1.0" }, capabilities: { experimentalApi: true } }); process.send({ method: "initialized", params: {} });
  const started = await process.request("thread/start", { cwd, approvalPolicy: "never", sandbox: "read-only" });
  await process.request("turn/start", { threadId: started.thread.id, input: [{ type: "text", text: "仅回复 READY-CODEX，不调用工具、不请求用户输入。" }] });
  await new Promise<void>(resolve => { const timer = setTimeout(resolve, 5000); process.on("record", record => { if (record.method === "turn/completed") { clearTimeout(timer); resolve(); } }); });
} finally {
  console.log(`CLOSING at ${Date.now() - begin} ms`); await process.close();
  writeFileSync(new URL("codex-protocol-timing.json", import.meta.url), JSON.stringify(records, null, 2) + "\n");
}
