import request from "supertest";
import { execFileSync } from "node:child_process";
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

it.each([
  { ref: undefined, root: true, command: "npx skills@latest add 'https://github.com/example/workflows' --skill='review'" },
  { ref: "main", root: false, command: "npx skills@latest add 'https://github.com/example/workflows/tree/main/skills/review' --skill='review'" },
  { ref: "feature/foo", root: false, command: "GH_HOST=github.com npx skills@latest add 'example/workflows/skills/review#feature%2Ffoo' --skill='review'" },
  { ref: commitA, root: false, command: `npx skills@latest add 'https://github.com/example/workflows/tree/${commitA}/skills/review' --skill='review'` },
])("preserves root and ref semantics in installation commands for $ref", async ({ ref, root, command }) => {
  github = await startGitHubSource({ [root ? "SKILL.md" : "skills/review/SKILL.md"]: skillMarkdown("review") });
  github.refs.set("feature/foo", commitA);
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows", ...(ref ? { ref } : {}) })).body.source;
  const detail = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  await platform.admin.patch(`/api/admin/skills/${detail.skills[0].id}`).send({ published: true }).expect(200);
  expect((await request(platform.app).get(`/api/skills/${detail.skills[0].id}/command`).expect(200)).body.command).toBe(command);
});

it("marks an existing constructor directory missing when a root skill takes priority", async () => {
  const detail = await discover({ "constructor/SKILL.md": skillMarkdown("nested") });
  const skill = detail.skills[0];
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true }).expect(200);
  github!.commits.set(commitB, { "SKILL.md": skillMarkdown("root"), "constructor/SKILL.md": skillMarkdown("nested") }); github!.refs.set("main", commitB);
  const result = (await platform!.admin.post(`/api/admin/skill-sources/${detail.source.id}/refresh`).expect(200)).body;
  expect(result.source.status).toBe("ready");
  expect(result.skills).toEqual(expect.arrayContaining([expect.objectContaining({ id: skill.id, missing: true, missingReason: "not_discovered" })]));
});

it("expands a short commit source to the complete SHA in its installation command", async () => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review") });
  github.refs.set("aaaaaaa", commitA);
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows/tree/aaaaaaa/skills/review" })).body.source;
  const detail = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  expect(detail.source.ref).toBe(commitA);
  await platform.admin.patch(`/api/admin/skills/${detail.skills[0].id}`).send({ published: true }).expect(200);
  expect((await request(platform.app).get(`/api/skills/${detail.skills[0].id}/command`).expect(200)).body.command)
    .toBe(`npx skills@latest add 'https://github.com/example/workflows/tree/${commitA}/skills/review' --skill='review'`);
});

it("does not leak unpublished or missing managed skills through existing API Key capabilities", async () => {
  const detail = await discover({ "skills/review/SKILL.md": skillMarkdown("review") });
  const skill = detail.skills[0];
  const capabilities = () => request(platform!.app).get("/api/capabilities").set("Authorization", `Bearer ${platform!.token}`).expect(200);
  expect((await capabilities()).body.skills.map((entry: { id: string }) => entry.id)).not.toContain(skill.id);
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true }).expect(200);
  expect((await capabilities()).body.skills.map((entry: { id: string }) => entry.id)).toContain(skill.id);
  github!.commits.set(commitB, {}); github!.refs.set("main", commitB);
  await platform!.admin.post(`/api/admin/skill-sources/${detail.source.id}/refresh`).expect(200);
  expect((await capabilities()).body.skills.map((entry: { id: string }) => entry.id)).not.toContain(skill.id);
});

it("retains publication and role grants across missing and reappearing source directories", async () => {
  const detail = await discover({ "skills/review/SKILL.md": skillMarkdown("review") });
  const skill = detail.skills[0];
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true, visibility: "restricted" }).expect(200);
  const role = (await platform!.admin.post("/api/admin/roles").send({ name: "Persistent readers" })).body.role;
  await platform!.admin.put(`/api/admin/roles/${role.id}/resources`).send({ resourceIds: [skill.id] }).expect(200);
  github!.commits.set(commitB, {}); github!.refs.set("main", commitB);
  const missing = (await platform!.admin.post(`/api/admin/skill-sources/${detail.source.id}/refresh`).expect(200)).body;
  expect(missing.skills).toEqual([expect.objectContaining({ id: skill.id, missing: true, published: true, missingReason: "directory_missing" })]);
  expect((await platform!.admin.get("/api/skills")).body.skills).toEqual([]);
  await platform!.admin.get(`/api/skills/${skill.id}/command`).expect(404);
  expect((await platform!.admin.get(`/api/admin/roles/${role.id}/resources`)).body.resourceIds).toEqual([skill.id]);
  const nextCommit = "c".repeat(40);
  github!.commits.set(nextCommit, { "skills/review/SKILL.md": skillMarkdown("renamed"), "skills/new/SKILL.md": skillMarkdown("new") }); github!.refs.set("main", nextCommit);
  const reappeared = (await platform!.admin.post(`/api/admin/skill-sources/${detail.source.id}/refresh`).expect(200)).body;
  expect(reappeared.skills).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: skill.id, name: "renamed", missing: false, published: true, visibility: "restricted" }),
    expect.objectContaining({ name: "new", published: false }),
  ]));
  expect((await platform!.admin.get(`/api/admin/roles/${role.id}/resources`)).body.resourceIds).toEqual([skill.id]);
});

it("generates a directory-bound POSIX command with exact safely quoted arguments", async () => {
  const name = "-review'$(printf injected)";
  const detail = await discover({ "skills/public/SKILL.md": skillMarkdown(name) });
  const skill = detail.skills[0];
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true }).expect(200);
  const result = await request(platform!.app).get(`/api/skills/${skill.id}/command?agent=codex`).expect(200);
  const argv = execFileSync("/bin/sh", ["-c", `npx() { printf '%s\\n' "$GH_HOST" "$@"; }\n${result.body.command}`], { encoding: "utf8" }).trim().split("\n");
  expect(argv).toEqual(["github.com", "skills@latest", "add", "example/workflows/skills/public", `--skill=${name}`, "-a", "codex"]);
  await request(platform!.app).get(`/api/skills/${skill.id}/command?agent=unknown-agent`).expect(400);
  await platform!.admin.patch(`/api/admin/skills/${skill.id}`).send({ visibility: "restricted" }).expect(200);
  await request(platform!.app).get(`/api/skills/${skill.id}/command`).expect(404);
  await platform!.admin.get(`/api/skills/${skill.id}/command`).expect(200);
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
