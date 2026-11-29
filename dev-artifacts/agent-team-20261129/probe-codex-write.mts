import { writeFileSync } from "node:fs";
import { JsonProcess } from "../../apps/api/src/modules/agents/process.js";
import { startAgent } from "../../apps/api/src/modules/agents/session.js";
const records: unknown[] = [];
const emit = JsonProcess.prototype.emit;
const send = JsonProcess.prototype.send;
JsonProcess.prototype.send = function(value) { console.log("OUT=" + JSON.stringify(value)); return send.call(this, value); };
JsonProcess.prototype.emit = function(name, ...args) {
  if (name === "record") {
    const record = args[0];
    const value = { method: record.method, requestId: record.id, turnId: record.params?.turnId ?? record.params?.turn?.id ?? record.result?.turn?.id,
      threadId: record.params?.threadId ?? record.result?.thread?.id, deltaBytes: record.params?.delta?.length, listeners: this.listenerCount("record") };
    records.push(value); console.log(JSON.stringify(value));
  }
  return emit.call(this, name, ...args);
};
let session;
try {
  session = await startAgent("codex", new URL("./", import.meta.url).pathname, { mode: "workspace_write", runTimeoutMs: 20_000, idleTimeoutMs: 15_000 });
  console.log(`session=${session.id}`);
  console.log(await session.run("在当前工作区创建 codex-write-probe.md，内容为 CODEX-WRITE-PROBE。仅使用写入文件工具，不运行终端。完成后回复 WRITTEN。", text => console.log(`visible=${text}`)));
} catch (error) { console.log(String(error)); }
finally { await session?.close(); JsonProcess.prototype.emit = emit; JsonProcess.prototype.send = send; writeFileSync(new URL("codex-write-protocol.json", import.meta.url), JSON.stringify(records, null, 2) + "\n"); }
