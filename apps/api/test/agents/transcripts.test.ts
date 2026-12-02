import { afterEach, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import request from "supertest";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let directory: string;
afterEach(async () => { await platform?.close(); platform = undefined; if (directory) rmSync(directory, { recursive: true, force: true }); });

async function team(worker = "claude", implementation = false) {
  directory = mkdtempSync(resolve(tmpdir(), "ach-native-records-"));
  const command = { executable: process.execPath, args: [resolve("test/fixtures/team-process.mjs"), "transcripts", directory, ...(implementation ? ["implement", "verify-native"] : [])] };
  const sessionRoots = Object.fromEntries(["codex", "claude", "pi", "antigravity"].map(kind => [kind, resolve(directory, kind)]));
  platform = await startPlatform({ agents: { commands: { codex: command, [worker]: command }, sessionRoots, maxRelaySteps: 10 } });
  const visitor = request(platform.app);
  const project = await visitor.post("/api/agent-workspaces").send({ name: "Project", path: implementation ? directory : process.cwd() }).expect(201);
  const task = await visitor.post("/api/agent-discussions").send({ workspaceId: project.body.workspace.id, title: "退款设计", goal: "设计退款状态机",
    mode: implementation ? "workspace_write" : "readonly", participants: [{ kind: "codex", role: "主持" }, { kind: worker, role: "评审" }] }).expect(201);
  const id = task.body.discussion.id;
  await visitor.post(`/api/agent-discussions/${id}/start`).expect(202);
  for (let i = 0; i < 200; i++) {
    const result = (await visitor.get(`/api/agent-discussions/${id}`).expect(200)).body;
    if (["waiting_user", "completed"].includes(result.discussion.status)) return { visitor, id, detail: result };
    if (result.discussion.status === "failed") throw new Error(result.discussion.error);
    await new Promise(done => setTimeout(done, 10));
  }
  throw new Error("Task did not settle");
}

it("a visitor reads the host's native input, reasoning, intermediate messages and tool results across resumed turns", async () => {
  const { visitor, id } = await team();
  const response = await visitor.get(`/api/agent-discussions/${id}/agents/codex/transcript`).expect(200);
  const entries = response.body.entries;
  expect(response.body.sessions[0].source).toBe("native");
  expect(entries.filter((entry: any) => entry.type === "input")).toHaveLength(2);
  expect(entries.some((entry: any) => entry.type === "thinking" && entry.text === "先确认退款状态机的边界")).toBe(true);
  expect(entries.some((entry: any) => entry.text === "我先检查项目文档。")).toBe(true);
  expect(entries.find((entry: any) => entry.type === "tool_call")).toMatchObject({ tool: "exec_command", input: { cmd: "cat README.md" } });
  expect(entries.find((entry: any) => entry.type === "tool_result").text).toBe("退款状态机文档");
});

it("a visitor reads Claude's native thinking, intermediate reply and paired tool result", async () => {
  const { visitor, id } = await team();
  const response = await visitor.get(`/api/agent-discussions/${id}/agents/claude/transcript`).expect(200);
  expect(response.body.entries.find((entry: any) => entry.type === "thinking").text).toBe("后端需要检查幂等约束");
  expect(response.body.entries.find((entry: any) => entry.type === "message").text).toBe("我正在检查后端接口。");
  expect(response.body.entries.find((entry: any) => entry.type === "tool_call")).toMatchObject({ tool: "Read", input: { file_path: "README.md" } });
  expect(response.body.entries.find((entry: any) => entry.type === "tool_result").text).toBe("原生文件中的仓库说明");
});

it("a visitor reads Pi's native conversation and tool records", async () => {
  const { visitor, id } = await team("pi");
  const response = await visitor.get(`/api/agent-discussions/${id}/agents/pi/transcript`).expect(200);
  expect(response.body.entries.find((entry: any) => entry.type === "thinking").text).toBe("快速核对状态转移");
  expect(response.body.entries.find((entry: any) => entry.type === "tool_call")).toMatchObject({ tool: "read", input: { path: "README.md" } });
  expect(response.body.entries.find((entry: any) => entry.type === "tool_result").text).toBe("Pi 原生读取结果");
});

it("native Pi and Claude tool results preserve image content for transcript rendering", async () => {
  const image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgN8AAAAASUVORK5CYII=";
  for (const kind of ["claude", "pi"] as const) {
    const { visitor, id } = await team(kind);
    const url = `/api/agent-discussions/${id}/agents/${kind}/transcript`;
    const session = (await visitor.get(url).expect(200)).body.sessions[0];
    const records = readFileSync(session.path, "utf8").trim().split("\n").map((line: string) => JSON.parse(line));
    const parent = kind === "claude" ? records.at(-1).uuid : records.at(-1).id;
    const media = kind === "claude"
      ? { uuid: "tool-image-result", parentUuid: parent, type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "image-tool", content: [{ type: "text", text: "截图结果" }, { type: "image", source: { type: "base64", media_type: "image/png", data: image } }] }] } }
      : { type: "message", id: "tool-image-result", parentId: parent, message: { role: "toolResult", toolCallId: "image-tool", toolName: "read", content: [{ type: "text", text: "截图结果" }, { type: "image", mimeType: "image/png", data: image }] } };
    appendFileSync(session.path, `${JSON.stringify(media)}\n`);
    const replay = (await visitor.get(url).expect(200)).body;
    expect(replay.entries.find((entry: any) => entry.type === "tool_result" && entry.callId === "image-tool").text).toBe("截图结果");
    expect(replay.entries.find((entry: any) => entry.type === "image" && entry.callId === "image-tool").imageDataUrl).toBe(`data:image/png;base64,${image}`);
  }
});

it("a visitor reads Antigravity's native thinking and execution steps", async () => {
  const { visitor, id } = await team("antigravity");
  const response = await visitor.get(`/api/agent-discussions/${id}/agents/antigravity/transcript`).expect(200);
  expect(response.body.entries.find((entry: any) => entry.type === "thinking").text).toBe("页面需要呈现退款处理状态");
  expect(response.body.entries.find((entry: any) => entry.type === "activity").text).toContain("Antigravity 原生执行结果");
  expect(response.body.entries.filter((entry: any) => entry.type === "input")).toHaveLength(1);
});

it("Pi transcript replay follows the selected branch rather than displaying abandoned replies", async () => {
  const { visitor, id } = await team("pi");
  const url = `/api/agent-discussions/${id}/agents/pi/transcript`;
  const first = (await visitor.get(url).expect(200)).body;
  const session = first.sessions[0];
  const records = [
    { type: "session", id: session.id, version: 3 },
    { type: "message", id: "common", parentId: null, message: { role: "user", content: "共同输入" } },
    { type: "message", id: "abandoned", parentId: "common", message: { role: "assistant", content: [{ type: "text", text: "已放弃的回答" }] } },
    { type: "message", id: "selected", parentId: "common", message: { role: "assistant", content: [{ type: "text", text: "选中的回答" }] } },
  ];
  writeFileSync(session.path, records.map(record => JSON.stringify(record)).join("\n") + "\n");
  const replay = (await visitor.get(url).expect(200)).body;
  expect(replay.entries.map((entry: any) => entry.text)).toEqual(["共同输入", "选中的回答"]);
});

it("a missing native file falls back to the task's persisted input, analysis and tool results", async () => {
  const { visitor, id } = await team();
  const url = `/api/agent-discussions/${id}/agents/claude/transcript`;
  const first = (await visitor.get(url).expect(200)).body;
  rmSync(first.sessions[0].path);
  const replay = (await visitor.get(url).expect(200)).body;
  expect(replay.sessions[0].source).toBe("platform");
  expect(replay.entries.find((entry: any) => entry.type === "input").text).toContain("检查异步回调和幂等约束");
  expect(replay.entries.find((entry: any) => entry.type === "thinking").text).toBe("核对接口和文件");
  expect(replay.entries.find((entry: any) => entry.type === "tool_result").text).toBe("仓库说明");
});

it("native replay pages older records and reads appended UTF-8 lines once, ignoring a partial final line", async () => {
  const { visitor, id } = await team();
  const url = `/api/agent-discussions/${id}/agents/codex/transcript`;
  const initial = (await visitor.get(url).expect(200)).body;
  const page = (await visitor.get(`${url}?limit=2`).expect(200)).body;
  const older = (await visitor.get(`${url}?limit=2&before=${encodeURIComponent(page.previousCursor)}`).expect(200)).body;
  expect(older.entries.map((entry: any) => entry.id)).toEqual(initial.entries.slice(-4, -2).map((entry: any) => entry.id));
  const record = JSON.stringify({ type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "新增中文记录" }] } });
  appendFileSync(initial.sessions[0].path, record.slice(0, -2));
  expect((await visitor.get(url).expect(200)).body.total).toBe(initial.total);
  appendFileSync(initial.sessions[0].path, record.slice(-2) + "\n");
  const updated = (await visitor.get(url).expect(200)).body;
  expect(updated.entries.at(-1).text).toBe("新增中文记录");
  expect(updated.total).toBe(initial.total + 1);
  expect((await visitor.get(url).expect(200)).body.total).toBe(updated.total);
  await visitor.get(`/api/agent-discussions/${id}/agents/pi/transcript`).expect(404);
});

it("native history reads directly from native files without duplicating tools or answers", async () => {
  const { visitor, id } = await team();
  const url = `/api/agent-discussions/${id}/agents/claude/transcript`;
  const replay = (await visitor.get(url).expect(200)).body;
  expect(replay.sessions[0].source).toBe("native");
  expect(replay.entries.filter((entry: any) => entry.type === "tool_call")).toHaveLength(1);
  expect(replay.entries.filter((entry: any) => entry.type === "message" && entry.text.includes("异步回调需要幂等处理"))).toHaveLength(1);
});

it("native history interleaves review, implementation and verification in actual task order", async () => {
  const { visitor, id } = await team("claude", true);
  const replay = (await visitor.get(`/api/agent-discussions/${id}/agents/claude/transcript`).expect(200)).body;
  const replies = replay.entries
    .filter((entry: any) => entry.type === "message" && entry.text !== "我正在检查后端接口。")
    .map((entry: any) => entry.text);
  expect(replies).toEqual(["异步回调需要幂等处理，状态机方案可行。", "已写入 delivery.md，异步回调设计已验证。", "已验收异步回调的实现。"]);
});

it("oversized native records are identified explicitly and history responses keep a bounded page size", async () => {
  const { visitor, id } = await team();
  const url = `/api/agent-discussions/${id}/agents/codex/transcript`;
  const first = (await visitor.get(url).expect(200)).body;
  appendFileSync(first.sessions[0].path, JSON.stringify({ type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "x".repeat(2_200_000) }] } }) + "\n");
  const record = JSON.stringify({ type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "正文".repeat(150000) }] } });
  appendFileSync(first.sessions[0].path, Array.from({ length: 12 }, () => record).join("\n") + "\n");
  const replay = await visitor.get(`${url}?limit=100`).expect(200);
  expect(Buffer.byteLength(replay.text)).toBeLessThan(2_097_152);
  expect(replay.body.previousCursor).not.toBe(null);
  const collected = [...replay.body.entries];
  let cursor = replay.body.previousCursor;
  for (let i = 0; cursor && i < 20; i++) {
    const older = await visitor.get(`${url}?limit=100&before=${encodeURIComponent(cursor)}`).expect(200);
    expect(Buffer.byteLength(older.text)).toBeLessThan(2_097_152);
    collected.push(...older.body.entries); cursor = older.body.previousCursor;
  }
  expect(collected.some((entry: any) => entry.truncated && entry.text.includes("原生记录过长"))).toBe(true);
});
