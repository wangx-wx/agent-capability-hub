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
  session = await startAgent("codex", new URL("./", import.meta.url).pathname, { runTimeoutMs: 45_000, idleTimeoutMs: 30_000 });
  console.log(`session=${session.id}`);
  console.log(await session.run("仅回复 READY-CODEX，不调用工具、不请求用户输入。", text => console.log(`visible=${text}`)));
} catch (error) { console.log(String(error)); }
finally { await session?.close(); JsonProcess.prototype.emit = emit; JsonProcess.prototype.send = send; writeFileSync(new URL("codex-connector-frames.json", import.meta.url), JSON.stringify(records, null, 2) + "\n"); }
