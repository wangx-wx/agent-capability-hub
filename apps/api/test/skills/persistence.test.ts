import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, expect, it } from "vitest";
import { createDatabase } from "../../src/database/client.js";
import { startPlatform } from "../fixtures/platform.js";
import { commitA, skillMarkdown, startGitHubSource } from "../fixtures/github-source.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let github: Awaited<ReturnType<typeof startGitHubSource>> | undefined;
let directory: string | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; await github?.close(); github = undefined; if (directory) rmSync(directory, { recursive: true }); directory = undefined; });

it("preserves the published snapshot across a database reopen without reading GitHub on browse", async () => {
  directory = mkdtempSync(join(tmpdir(), "ach-skills-test-"));
  const path = join(directory, "platform.sqlite");
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review") });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } }, createDatabase(path));
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const detail = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  const skill = detail.skills[0];
  await platform.admin.patch(`/api/admin/skills/${skill.id}`).send({ published: true }).expect(200);
  await platform.close(); platform = undefined;
  const reads = github.requests.length;
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } }, createDatabase(path));
  const catalog = await request(platform.app).get("/api/skills").expect(200);
  expect(catalog.body.skills).toEqual([expect.objectContaining({ id: skill.id, name: "review", commitSha: commitA, parsedAt: detail.source.parsedAt })]);
  expect(github.requests).toHaveLength(reads);
});
