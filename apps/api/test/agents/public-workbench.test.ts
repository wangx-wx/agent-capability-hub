import { afterEach, expect, it } from "vitest";
import request from "supertest";
import { resolve } from "node:path";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });

it("a local visitor can create a project task and run its team without logging in", async () => {
  const command = { executable: process.execPath, args: [resolve("test/fixtures/team-process.mjs")] };
  platform = await startPlatform({ agents: { commands: { codex: command, claude: command } } });
  const visitor = request(platform.app);
  const project = await visitor.post("/api/agent-workspaces").send({ name: "Local project", path: process.cwd() }).expect(201);
  const task = await visitor.post("/api/agent-discussions").send({ workspaceId: project.body.workspace.id, title: "退款设计", goal: "设计退款状态机",
    participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }] }).expect(201);
  const id = task.body.discussion.id;
  await visitor.post(`/api/agent-discussions/${id}/start`).expect(202);
  let result;
  for (let i = 0; i < 200; i++) {
    result = (await visitor.get(`/api/agent-discussions/${id}`).expect(200)).body;
    if (["completed", "failed"].includes(result.discussion.status)) break;
    await new Promise(done => setTimeout(done, 10));
  }
  expect(result.discussion.status, result.discussion.error).toBe("completed");
  expect(result.discussion.result).toContain("异步回调审查");
  expect((await visitor.get("/api/agent-workspaces").expect(200)).body.workspaces[0].id).toBe(project.body.workspace.id);
});
