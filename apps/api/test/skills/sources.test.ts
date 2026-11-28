import { afterEach, expect, it } from "vitest";
import request from "supertest";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });

it("lets an administrator register and retrieve a public GitHub skill source", async () => {
  platform = await startPlatform();
  const created = await platform.admin.post("/api/admin/skill-sources")
    .send({ url: "https://github.com/example/workflows" }).expect(201);
  const sources = await platform.admin.get("/api/admin/skill-sources").expect(200);
  expect(sources.body.sources).toEqual([expect.objectContaining({
    id: created.body.source.id, url: "https://github.com/example/workflows", status: "pending", commitSha: null, parsedAt: null,
  })]);
});

it("rejects non-GitHub, file, credential and traversal URLs without registering sources", async () => {
  platform = await startPlatform();
  for (const url of ["https://example.com/o/r", "https://github.com/o/r/blob/main/SKILL.md", "https://user@github.com/o/r", "https://github.com/o/r/tree/main/%2e%2e/skills", "https://github.com/o/r?x=1", "https://github.com/o/r/tree/main/a%2F..%2Fb"]) {
    await platform.admin.post("/api/admin/skill-sources").send({ url }).expect(400);
  }
  await platform.admin.post("/api/admin/skill-sources").send({}).expect(400);
  expect((await platform.admin.get("/api/admin/skill-sources")).body.sources).toEqual([]);
});

it("keeps skill source registration and listing behind administrator authentication", async () => {
  platform = await startPlatform();
  await request(platform.app).post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" }).expect(401);
  await request(platform.app).get("/api/admin/skill-sources").expect(401);
  expect((await platform.admin.get("/api/admin/skill-sources")).body.sources).toEqual([]);
});
