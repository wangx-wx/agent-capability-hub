import { afterEach, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import request from "supertest";
import { startPlatform } from "../fixtures/platform.js";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

const mentionFixture = (kind: string, scenario: string) => ({
  executable: process.execPath,
  args: [resolve("test/fixtures/mention-process.mjs"), kind, scenario],
});

const teamFixture = (...extra: string[]) => ({
  executable: process.execPath,
  args: [resolve("test/fixtures/team-process.mjs"), ...extra],
});

async function waitForStatus(app: any, id: string, predicate: (body: any) => boolean) {
  for (let i = 0; i < 200; i++) {
    const body = (await request(app).get(`/api/agent-discussions/${id}`).expect(200)).body;
    if (predicate(body)) return body;
    if (body.discussion.status === "failed") throw new Error(body.discussion.error);
    await new Promise(done => setTimeout(done, 15));
  }
  throw new Error("Discussion did not settle");
}

it("serializes multiple @mentions in order within the same workspace", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "ach-team-multi-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        codex: mentionFixture("codex", "multi-mention"),
        pi: mentionFixture("pi", "multi-mention"),
        claude: mentionFixture("claude", "multi-mention"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(dir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: dir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "多人串行",
    goal: "同时点名两个成员",
    participants: [
      { kind: "codex", role: "主理人" },
      { kind: "pi", role: "前端" },
      { kind: "claude", role: "文档" },
    ],
    hostKind: "codex",
    collaborationMode: "leader",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitForStatus(platform.app, created.body.discussion.id, (body) =>
    body.discussion.status === "waiting_user" && body.messages.length === 4,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["codex", "pi", "claude", "codex"]);
});

it("allows agents to write files directly in the workspace without separate readonly/write mode split", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "ach-team-write-"));
  const command = teamFixture("implement");
  const platform = await startPlatform({ agents: { commands: { codex: command, claude: command } } });
  cleanups.push(async () => { await platform.close(); rmSync(dir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: dir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "直接落盘",
    goal: "写入退款状态机文档",
    participants: [{ kind: "codex", role: "主理人" }, { kind: "claude", role: "后端" }],
    hostKind: "codex",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitForStatus(platform.app, created.body.discussion.id, (body) => body.discussion.status === "waiting_user");
  expect(readFileSync(resolve(dir, "delivery.md"), "utf8")).toContain("退款状态机");
  expect(detail.messages.some((m: any) => m.text.includes("已写入 delivery.md"))).toBe(true);
});

it("routes a follow-up user message with @mention directly to the target agent", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "ach-team-followup-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        codex: mentionFixture("codex", "direct-stop"),
        pi: mentionFixture("pi", "direct-stop"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(dir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: dir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "后续定向补充",
    goal: "测试后续 @pi",
    participants: [{ kind: "codex", role: "主理人" }, { kind: "pi", role: "前端" }],
    hostKind: "codex",
    collaborationMode: "direct",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  await waitForStatus(platform.app, created.body.discussion.id, (body) => body.discussion.status === "waiting_user" && body.messages.length === 2);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/messages`)
    .send({ text: "@pi 再加一个减速按钮" }).expect(201);
  const after = await waitForStatus(platform.app, created.body.discussion.id, (body) =>
    body.discussion.status === "waiting_user" && body.messages.length === 4,
  );
  expect(after.messages.at(-1).sender).toBe("pi");
});
