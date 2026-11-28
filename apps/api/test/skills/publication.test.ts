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
