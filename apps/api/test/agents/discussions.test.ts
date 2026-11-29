import { afterEach, expect, it } from "vitest";
import { resolve } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createDatabase } from "../../src/database/client.js";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let directory: string | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; if (directory) rmSync(directory, { recursive: true, force: true }); directory = undefined; });
const command = { executable: process.execPath, args: [resolve("test/fixtures/agent-process.mjs")] };
async function draft(path = process.cwd()) {
  const workspace = await platform!.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path }).expect(201);
  return (await platform!.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "Discussion", goal: "Design", participants: [{ kind: "codex", role: "Design" }, { kind: "pi", role: "Review" }] }).expect(201)).body.discussion.id as string;
}

async function waitFor(id: string, status: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const response = await platform!.admin.get(`/api/admin/agent-discussions/${id}`).expect(200);
    if (response.body.discussion.status === status) return response.body;
    if (response.body.discussion.status === "failed") throw new Error(response.body.discussion.error);
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error(`Discussion did not reach ${status}`);
}

it("agents automatically read and respond to each other's proposals before publishing a final plan", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "Refund design", goal: "设计退款架构", background: "需要防止重复退款", participants: [{ kind: "codex", role: "技术设计" }, { kind: "pi", role: "独立审查" }] }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const detail = await waitFor(id, "completed");
  expect(detail.messages).toHaveLength(7);
  expect(detail.messages.filter((message: any) => message.stage === 2).map((message: any) => message.text)).toEqual(["回应提案：需要处理异步回调。", "回应提案：需要处理异步回调。"]);
  expect(detail.messages.filter((message: any) => message.stage === 3).every((message: any) => message.text.includes("异步回调"))).toBe(true);
  const review = detail.messages.find((message: any) => message.stage === 2);
  const peerProposal = detail.messages.find((message: any) => message.stage === 1 && message.sender !== review.sender);
  expect(review.replyTo).toContain(peerProposal.id);
  expect(detail.discussion.result).toBe("最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。");
});

it("concurrent start requests cannot create duplicate agent runs", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } });
  const id = await draft();
  const responses = await Promise.all([platform.admin.post(`/api/admin/agent-discussions/${id}/start`), platform.admin.post(`/api/admin/agent-discussions/${id}/start`)]);
  expect(responses.map((response) => response.status).sort()).toEqual([202, 409]);
  const detail = await waitFor(id, "completed");
  expect(detail.messages).toHaveLength(7);
});

it("administrator can cancel while a native agent is still starting", async () => {
  platform = await startPlatform({ agents: { commands: { codex: { ...command, args: [...command.args, "stall"] }, pi: command }, timeoutMs: 5000 } });
  const id = await draft();
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/cancel`).expect(202);
  const detail = await waitFor(id, "cancelled");
  expect(detail.messages).toEqual([]);
  expect(detail.members.every((member: any) => member.status === "stopped")).toBe(true);
});

it("paused discussions accept user input and resume automatic replies with the new requirement", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } });
  const id = await draft();
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/pause`).expect(202);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "增加 REQUIRE-901" }).expect(201);
  const paused = await waitFor(id, "paused");
  expect(paused.messages.some((message: any) => message.sender === "user")).toBe(true);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  expect((await waitFor(id, "completed")).discussion.result).toContain("用户补充 REQUIRE-901 已纳入");
});

it("a completed discussion and its references survive reopening SQLite", async () => {
  directory = mkdtempSync(resolve(tmpdir(), "ach-discussion-test-"));
  const path = resolve(directory, "test.sqlite");
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } }, createDatabase(path));
  const id = await draft();
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const before = await waitFor(id, "completed");
  await platform.close(); platform = undefined;
  platform = await startPlatform(undefined, createDatabase(path));
  const after = await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200);
  expect(after.body.messages).toEqual(before.messages);
  expect(after.body.discussion.result).toBe(before.discussion.result);
});

it("malformed participants are rejected without starting a process", async () => {
  platform = await startPlatform();
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id, title: "Invalid", goal: "Discuss", participants: [null, { kind: "pi", role: "Review" }] }).expect(400);
  expect((await platform.admin.get("/api/admin/agent-discussions").expect(200)).body.discussions).toEqual([]);
});

it("retrying a failed stage restores each new agent's own earlier proposal and keeps successful peer replies", async () => {
  directory = mkdtempSync(resolve(tmpdir(), "ach-discussion-retry-"));
  platform = await startPlatform({ agents: { commands: { codex: { ...command, args: [...command.args, "recover"] }, pi: command } } });
  const id = await draft(directory);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  await waitFor(id, "failed");
  // Wait for cleanup to publish stopped/failed participant states before retrying.
  for (let attempt = 0; attempt < 100; attempt++) {
    const detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.members.every((member: any) => ["failed", "stopped"].includes(member.status))) break;
    await new Promise((done) => setTimeout(done, 10));
  }
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const completed = await waitFor(id, "completed");
  expect(completed.messages.filter((message: any) => message.stage === 2)).toHaveLength(2);
  expect(completed.messages.find((message: any) => message.stage === 2 && message.sender === "codex").text).toBe("回应提案：需要处理异步回调。");
});

it("a requirement arriving during final summary is processed before the discussion is completed", async () => {
  platform = await startPlatform({ agents: { commands: { codex: { ...command, args: [...command.args, "slow-summary"] }, pi: command } } });
  const id = await draft();
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  for (let attempt = 0; attempt < 100; attempt++) {
    const detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.discussion.stage === 4) break;
    await new Promise((done) => setTimeout(done, 5));
  }
  await platform.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "增加 REQUIRE-901" }).expect(201);
  const completed = await waitFor(id, "completed");
  expect(completed.discussion.result).toContain("用户补充 REQUIRE-901 已纳入");
});
