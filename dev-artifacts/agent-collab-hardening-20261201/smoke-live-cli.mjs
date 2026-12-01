import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startAgent } from "../../apps/api/dist/modules/agents/session.js";

const kinds = process.argv.slice(2);
const targets = kinds.length ? kinds : ["codex", "pi"];
const dir = mkdtempSync(join(tmpdir(), "ach-live-smoke-"));

console.log(`Workspace: ${dir}`);
const results = [];

try {
  for (const kind of targets) {
    const started = Date.now();
    console.log(`\n=== Testing ${kind} (full_auto) ===`);
    let session;
    try {
      session = await startAgent(kind, dir, {
        permissionMode: "full_auto",
        timeoutMs: 60_000,
        idleTimeoutMs: 120_000,
        runTimeoutMs: 180_000,
      });
      const filename = `smoke-${kind}.txt`;
      const prompt = `请在当前目录创建文件 ${filename}，内容为 "OK-${kind}"，然后简短回复 "DONE-${kind}"。`;
      const reply = await session.run(prompt);
      const fileOk = existsSync(join(dir, filename)) && readFileSync(join(dir, filename), "utf8").includes(`OK-${kind}`);
      const elapsedMs = Date.now() - started;
      console.log(`Status: OK (${elapsedMs} ms) | fileOk=${fileOk} | sessionId=${session.id}`);
      console.log(`Reply: ${reply.slice(0, 200)}`);
      results.push({ kind, ok: true, fileOk, elapsedMs, sessionId: session.id, reply: reply.slice(0, 200) });
    } catch (error) {
      const elapsedMs = Date.now() - started;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Status: FAILED (${elapsedMs} ms) | ${message}`);
      results.push({ kind, ok: false, elapsedMs, error: message });
    } finally {
      if (session) await session.close();
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("\nSummary:", JSON.stringify(results, null, 2));
if (results.some(item => !item.ok)) process.exitCode = 1;
