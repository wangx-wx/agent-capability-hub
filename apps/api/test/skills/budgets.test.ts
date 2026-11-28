import { afterEach, expect, it } from "vitest";
import { startPlatform } from "../fixtures/platform.js";
import { skillMarkdown, startGitHubSource } from "../fixtures/github-source.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let github: Awaited<ReturnType<typeof startGitHubSource>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; await github?.close(); github = undefined; });

it.each([
  { limits: { restRequests: 1 }, code: "rest_budget" },
  { limits: { rawRequests: 0 }, code: "raw_budget" },
  { limits: { fileBytes: 10 }, code: "file_too_large" },
])("marks $code exhaustion as incomplete without publishing a false empty snapshot", async ({ limits, code }) => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review") });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl, limits } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.source).toMatchObject({ status: "incomplete", errorCode: code, commitSha: null, parsedAt: null });
  expect(result.body.skills).toEqual([]);
  if (limits.restRequests !== undefined) expect(github.requests.filter((path) => path.startsWith("/api/")).length).toBeLessThanOrEqual(limits.restRequests);
  if (limits.rawRequests !== undefined) expect(github.requests.filter((path) => path.startsWith("/raw/")).length).toBeLessThanOrEqual(limits.rawRequests);
});

it("rejects overlapping refreshes of the same source", async () => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review") }); github.delayMs = 30;
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const first = platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).then((response) => response);
  while (!github.requests.length) await new Promise((resolve) => setTimeout(resolve, 1));
  await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(409);
  expect((await first).status).toBe(200);
});

it("uses one deadline for the entire refresh and aborts an outstanding network read", async () => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review") }); github.delayMs = 35;
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl, limits: { timeoutMs: 55 } } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.source).toMatchObject({ status: "incomplete", errorCode: "timeout", commitSha: null });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(github.aborted).toBeGreaterThan(0);
});
