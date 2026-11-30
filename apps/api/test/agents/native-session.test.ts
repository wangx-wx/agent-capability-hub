import { afterEach, expect, it } from "vitest";
import { resolve } from "node:path";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { startAgent, defaultAgentCommand, type AgentSession } from "../../src/modules/agents/session.js";

let session: AgentSession | undefined;
afterEach(async () => { await session?.close(); session = undefined; });
const commands = { codex: { executable: process.execPath, args: [resolve("test/fixtures/agent-process.mjs")] } };

it.each(["codex", "claude", "pi", "antigravity"] as const)("%s exposes public analysis and correlated tool results through its native connector", async kind => {
  session = await startAgent(kind, process.cwd(), { commands: { [kind]: commands.codex } });
  const events: any[] = [];
  await session.run("Trace", undefined, event => events.push(event));
  expect(events.find(event => event.type === "thinking")?.text).toBe("检查文件内容");
  const call = events.find(event => event.type === "tool_call");
  const result = events.find(event => event.type === "tool_result");
  expect(call.callId).toBe("call-1");
  expect(result).toMatchObject({ callId: "call-1", output: "FILE-CONTENT" });
});

it("Codex keeps a dedicated conversation and streams Unicode through the native process boundary", async () => {
  session = await startAgent("codex", process.cwd(), { commands });
  expect(await session.run("Remember 中文\u2028ORCHID-729")).toBe("ACK");
  const deltas: string[] = [];
  expect(await session.run("Recall", (text) => deltas.push(text))).toBe("中文\u2028ORCHID-729");
  expect(deltas.join("")).toBe("中文\u2028ORCHID-729");
  expect(session.id).toEqual(expect.any(String));
});

it("Claude accepts the next message in the same streaming conversation", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex } });
  expect(await session.run("Remember CLAUDE-841")).toBe("ACK");
  expect(await session.run("Recall")).toBe("CLAUDE-841");
});

it("Antigravity exchanges two turns through ACP in a dedicated session", async () => {
  session = await startAgent("antigravity", process.cwd(), { commands: { antigravity: commands.codex } });
  expect(await session.run("Remember AGY-623")).toBe("ACK");
  expect(await session.run("Recall")).toBe("AGY-623");
});

it("Antigravity replies to an unsupported JSON-RPC request with numeric id zero", async () => {
  session = await startAgent("antigravity", process.cwd(), { commands: { antigravity: commands.codex } });
  expect(await session.run("UnsupportedRequest")).toBe("UNSUPPORTED-REPLIED");
});

it("Pi waits for a settled run and keeps its RPC conversation", async () => {
  session = await startAgent("pi", process.cwd(), { commands: { pi: commands.codex } });
  expect(await session.run("Remember PI-516")).toBe("ACK");
  expect(await session.run("Recall")).toBe("PI-516");
});

it("an exited native process cannot publish partial output as a completed reply", async () => {
  session = await startAgent("codex", process.cwd(), { commands });
  await expect(session.run("Partial")).rejects.toThrow("进程结束");
});

it("closing an owned session cancels an active turn promptly", async () => {
  session = await startAgent("codex", process.cwd(), { commands, timeoutMs: 2000 });
  const turn = session.run("Wait");
  const cancelled = expect(turn).rejects.toThrow("进程结束");
  await session.close();
  await cancelled;
});

it("a delayed completion from another Codex turn does not finish the current reply", async () => {
  session = await startAgent("codex", process.cwd(), { commands });
  expect(await session.run("Stale")).toBe("CURRENT");
});

it("an invalid native event fails the turn without crashing the host process", async () => {
  session = await startAgent("codex", process.cwd(), { commands, timeoutMs: 300 });
  await expect(session.run("BrokenEvent")).rejects.toThrow("协议事件无效");
});

it("Claude permission requests are visible failures instead of waiting indefinitely", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex }, timeoutMs: 300 });
  await expect(session.run("Permission")).rejects.toThrow("额外权限");
});

it("Claude can recover from a rate-limit retry notification and complete the same turn", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex }, timeoutMs: 1000 });
  expect(await session.run("Retry")).toBe("RECOVERED");
});

it("Claude terminal provider failures cannot be published as completed replies", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex } });
  await expect(session.run("Fatal")).rejects.toThrow("quota_exhausted");
});

it("native token telemetry does not consume the visible reply budget", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex }, outputBytes: 32 });
  expect(await session.run("Telemetry")).toBe("SMALL");
});

it("visible replies remain bounded independently of protocol telemetry", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex }, outputBytes: 32 });
  await expect(session.run("LongReply")).rejects.toThrow("回答超过预算");
});

it("protocol traffic retains its own bounded budget", async () => {
  session = await startAgent("claude", process.cwd(), { commands: { claude: commands.codex }, protocolBytes: 1024 });
  await expect(session.run("Telemetry")).rejects.toThrow("协议输出超过预算");
});

it("an active ACP turn can outlive the short RPC startup timeout", async () => {
  session = await startAgent("antigravity", process.cwd(), { commands: { antigravity: commands.codex }, timeoutMs: 180, runTimeoutMs: 1200, idleTimeoutMs: 180 });
  expect(await session.run("Active")).toBe("step".repeat(6));
});

it.each(["codex", "claude", "pi", "antigravity"] as const)("a recreated %s connector resumes its dedicated native conversation", async kind => {
  const directory = mkdtempSync(resolve(tmpdir(), "ach-native-resume-"));
  const command = { ...commands.codex, args: [...commands.codex.args, "persist"] };
  try {
    session = await startAgent(kind, directory, { commands: { [kind]: command } });
    await session.run("Remember RESUME-843");
    const id = session.id; await session.close();
    session = await startAgent(kind, directory, { commands: { [kind]: command }, resumeSessionId: id });
    expect(await session.run("Recall")).toBe("RESUME-843");
    expect(session.id).toBe(id);
    expect(session.resumed).toBe(true);
  } finally { await session?.close(); session = undefined; rmSync(directory, { recursive: true, force: true }); }
});

it("Codex additional input targets its active native turn", async () => {
  session = await startAgent("codex", process.cwd(), { commands });
  const run = session.run("Wait");
  let delivered = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    delivered = await session.supplement("STEER-513");
    if (delivered) break;
    await new Promise(done => setTimeout(done, 5));
  }
  expect(delivered).toBe(true);
  expect(await run).toBe("STEER-513");
});

it("Antigravity uses its native workspace edit mode for an authorized implementation", async () => {
  const directory = mkdtempSync(resolve(tmpdir(), "ach-agy-write-"));
  try {
    session = await startAgent("antigravity", directory, { commands: { antigravity: commands.codex }, mode: "workspace_write" });
    expect(await session.run("WriteNative")).toBe("WRITTEN");
    expect(readFileSync(resolve(directory, "native-delivery.md"), "utf8")).toBe("AGY-WRITE-942\n");
  } finally { await session?.close(); session = undefined; rmSync(directory, { recursive: true, force: true }); }
});

it("Codex negotiates the native server capabilities before starting a conversation", async () => {
  session = await startAgent("codex", process.cwd(), { commands: { codex: { ...commands.codex, args: [...commands.codex.args, "experimental-only"] } } });
  expect(await session.run("Remember NEGOTIATED-618")).toBe("ACK");
  expect(await session.run("Recall")).toBe("NEGOTIATED-618");
});

it("Codex waits for native thread startup rather than treating its creation response as ready", async () => {
  session = await startAgent("codex", process.cwd(), { commands: { codex: { ...commands.codex, args: [...commands.codex.args, "startup-late"] } } });
  expect(await session.run("Remember READY-THREAD-914")).toBe("ACK");
});

it("default CLI commands preserve native tools, extensions, and MCP without artificial restrictions", () => {
  const pi = defaultAgentCommand("pi", "sess-1");
  expect(pi.args).not.toContain("--tools");
  expect(pi.args).not.toContain("--no-extensions");
  expect(pi.args).not.toContain("--no-mcp");
  const claude = defaultAgentCommand("claude", "sess-1");
  expect(claude.args).not.toContain("--tools");
  expect(claude.args).not.toContain("--strict-mcp-config");
  expect(claude.args).not.toContain("--mcp-config");
  expect(claude.args).toContain("--permission-mode");
  expect(claude.args).toContain("acceptEdits");
});

it.each(["codex", "claude", "antigravity"] as const)("%s forwards native permission approval without idle-timeout expiry", async kind => {
  const seen: any[] = [];
  session = await startAgent(kind, process.cwd(), {
    commands: { [kind]: commands.codex },
    idleTimeoutMs: 80,
    runTimeoutMs: 2000,
    onApproval: async (request) => {
      seen.push(request);
      await new Promise(done => setTimeout(done, 140));
      return "allow";
    },
  });
  expect(await session.run("Permission")).toBe("APPROVED");
  expect(seen).toHaveLength(1);
  expect(seen[0].kind).toBe(kind);
});

it.each(["codex", "claude", "antigravity"] as const)("%s forwards native permission denial cleanly", async kind => {
  session = await startAgent(kind, process.cwd(), {
    commands: { [kind]: commands.codex },
    onApproval: async () => "deny",
  });
  expect(await session.run("Permission")).toBe("DECLINED");
});

it("idle timeout error includes captured stderr diagnostics", async () => {
  session = await startAgent("codex", process.cwd(), { commands, idleTimeoutMs: 80, runTimeoutMs: 1000 });
  await expect(session.run("StderrTimeout")).rejects.toThrow("waiting on upstream mcp");
});
