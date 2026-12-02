import { afterEach, expect, it } from "vitest";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startPlatform } from "../fixtures/platform.js";
import request from "supertest";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });

it("administrator can register a local workspace and retrieve its canonical path", async () => {
  platform = await startPlatform();
  const created = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Current project", path: process.cwd() }).expect(201);
  const listed = await platform.admin.get("/api/admin/agent-workspaces").expect(200);
  expect(listed.body.workspaces).toEqual([{ id: created.body.workspace.id, name: "Current project", path: realpathSync(process.cwd()), createdAt: expect.any(String) }]);
});

it("administrator can inspect installed agent executables without starting a model conversation", async () => {
  platform = await startPlatform({ agents: { commands: { codex: { executable: process.execPath }, claude: { executable: "/does-not-exist/claude" } } } });
  const response = await platform.admin.get("/api/admin/coding-agents").expect(200);
  expect(response.body.agents.map((agent: any) => agent.kind)).toEqual(["codex", "claude", "antigravity", "pi"]);
  expect(response.body.agents.find((agent: any) => agent.kind === "codex").installed).toBe(true);
  expect(response.body.agents.find((agent: any) => agent.kind === "claude").installed).toBe(false);
});

it("anonymous visitors and ordinary members cannot access local workspaces or launch agents", async () => {
  platform = await startPlatform();
  await request(platform.app).get("/api/admin/agent-workspaces").expect(401);
  const role = await platform.admin.post("/api/admin/roles").send({ name: "Viewer" }).expect(201);
  const created = await platform.admin.post("/api/admin/users").send({ username: "viewer", roleIds: [role.body.role.id] }).expect(201);
  const viewer = request.agent(platform.app);
  await viewer.post("/api/auth/login").send({ username: "viewer", password: created.body.initialPassword }).expect(200);
  await viewer.get("/api/admin/agent-workspaces").expect(403);
  await viewer.post("/api/admin/agent-discussions/anything/start").expect(403);
  await viewer.get("/api/admin/agent-discussions/anything/events").expect(403);
});

it("deletes a single discussion (including while running) without removing workspace files", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ach-del-task-"));
  writeFileSync(join(dir, "keep.txt"), "safe");
  try {
    platform = await startPlatform({
      agents: {
        commands: { codex: { executable: process.execPath, args: [resolve("test/fixtures/mention-process.mjs"), "codex", "approval"] } },
        timeoutMs: 3000,
      },
    });
    const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "DelProj", path: dir }).expect(201);
    const created = await request(platform.app).post("/api/agent-discussions").send({
      workspaceId: ws.body.workspace.id,
      title: "待删除任务",
      goal: "测试删除运行中任务",
      participants: [{ kind: "codex", role: "执行者" }],
      permissionMode: "workspace_approval",
    }).expect(201);
    const id = created.body.discussion.id;

    await request(platform.app).post(`/api/agent-discussions/${id}/start`).expect(202);
    await new Promise(done => setTimeout(done, 150));

    const deleted = await request(platform.app).delete(`/api/agent-discussions/${id}`).expect(200);
    expect(deleted.body).toEqual({ deleted: true, id });
    await request(platform.app).get(`/api/agent-discussions/${id}`).expect(404);
    await request(platform.app).delete(`/api/agent-discussions/${id}`).expect(404);
    expect(existsSync(join(dir, "keep.txt"))).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("deletes a workspace and cascades its discussions without touching disk directory", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ach-del-ws-"));
  writeFileSync(join(dir, "keep.txt"), "safe");
  try {
    platform = await startPlatform();
    const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "CascadeProj", path: dir }).expect(201);
    const wsId = ws.body.workspace.id;
    const t1 = await request(platform.app).post("/api/agent-discussions").send({
      workspaceId: wsId, title: "任务1", goal: "目标1", participants: [{ kind: "codex", role: "A" }],
    }).expect(201);
    const t2 = await request(platform.app).post("/api/agent-discussions").send({
      workspaceId: wsId, title: "任务2", goal: "目标2", participants: [{ kind: "codex", role: "A" }],
    }).expect(201);

    const res = await request(platform.app).delete(`/api/agent-workspaces/${wsId}`).expect(200);
    expect(res.body).toEqual({ deleted: true, id: wsId, deletedDiscussions: 2 });
    const listWs = await request(platform.app).get("/api/agent-workspaces").expect(200);
    expect(listWs.body.workspaces).toEqual([]);
    await request(platform.app).get(`/api/agent-discussions/${t1.body.discussion.id}`).expect(404);
    await request(platform.app).get(`/api/agent-discussions/${t2.body.discussion.id}`).expect(404);
    await request(platform.app).delete(`/api/agent-workspaces/${wsId}`).expect(404);
    expect(existsSync(join(dir, "keep.txt"))).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
