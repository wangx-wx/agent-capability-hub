import request from "supertest";
import { afterEach, expect, it } from "vitest";
import { startPlatform } from "../fixtures/platform.js";
import { commitA, commitB, skillMarkdown, startGitHubSource } from "../fixtures/github-source.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let github: Awaited<ReturnType<typeof startGitHubSource>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; await github?.close(); github = undefined; });

async function discover(files: Record<string, string>, url = "https://github.com/example/workflows") {
  github = await startGitHubSource(files);
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url }).expect(201)).body.source;
  const detail = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  return detail;
}

it("publishes only administrator-selected skills to the anonymous catalog", async () => {
  const detail = await discover({ "skills/review/SKILL.md": skillMarkdown("review", "Review changes") });
  const skill = detail.skills[0];
  expect((await request(platform!.app).get("/api/skills").expect(200)).body.skills).toEqual([]);
  await request(platform!.app).patch(`/api/admin/skills/${skill.id}`).send({ published: true }).expect(401);
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true, visibility: "public" }).expect(200);
  expect((await request(platform!.app).get("/api/skills").expect(200)).body.skills).toEqual([expect.objectContaining({ id: skill.id, name: "review", commitSha: commitA })]);
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: false }).expect(200);
  expect((await request(platform!.app).get("/api/skills")).body.skills).toEqual([]);
});

it("filters special published skills by session roles and applies grant removal immediately", async () => {
  const detail = await discover({ "skills/private/SKILL.md": skillMarkdown("special") });
  const skill = detail.skills[0];
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true, visibility: "restricted" }).expect(200);
  const role = (await platform!.admin.post("/api/admin/roles").send({ name: "Skill readers" })).body.role;
  const other = (await platform!.admin.post("/api/admin/roles").send({ name: "Other readers" })).body.role;
  await platform!.admin.put(`/api/admin/roles/${role.id}/resources`).send({ resourceIds: [skill.id] }).expect(200);
  const created = (await platform!.admin.post("/api/admin/users").send({ username: "skill-reader", roleIds: [other.id, role.id] })).body;
  const browser = request.agent(platform!.app);
  await browser.post("/api/auth/login").send({ username: "skill-reader", password: created.initialPassword }).expect(200);
  expect((await request(platform!.app).get("/api/skills")).body.skills).toEqual([]);
  expect((await browser.get("/api/skills")).body.skills.map((entry: { id: string }) => entry.id)).toEqual([skill.id]);
  expect((await platform!.admin.get("/api/skills")).body.skills.map((entry: { id: string }) => entry.id)).toEqual([skill.id]);
  await browser.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" }).expect(403);
  await browser.patch(`/api/admin/skills/${skill.id}`).send({ published: false }).expect(403);
  await platform!.admin.put(`/api/admin/roles/${role.id}/resources`).send({ resourceIds: [] }).expect(200);
  expect((await browser.get("/api/skills")).body.skills).toEqual([]);
});
