import { afterEach, expect, it } from "vitest";
import { realpathSync } from "node:fs";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });

it("administrator can register a local workspace and retrieve its canonical path", async () => {
  platform = await startPlatform();
  const created = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Current project", path: process.cwd() }).expect(201);
  const listed = await platform.admin.get("/api/admin/agent-workspaces").expect(200);
  expect(listed.body.workspaces).toEqual([{ id: created.body.workspace.id, name: "Current project", path: realpathSync(process.cwd()), createdAt: expect.any(String) }]);
});
