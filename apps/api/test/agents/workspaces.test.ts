import { afterEach, expect, it } from "vitest";
import { realpathSync } from "node:fs";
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
