import { afterEach, expect, it } from "vitest";
import { startPlatform } from "../fixtures/platform.js";
import { commitA, commitB, skillMarkdown, startGitHubSource } from "../fixtures/github-source.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
let github: Awaited<ReturnType<typeof startGitHubSource>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; await github?.close(); github = undefined; });

it("discovers skill metadata at a fixed commit without reading supporting resources", async () => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("review", "Review code"), "skills/review/scripts/run.sh": "do not download" });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" }).expect(201)).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body).toMatchObject({ source: { status: "ready", commitSha: commitA }, skills: [{ name: "review", description: "Review code", repoRelativeDir: "skills/review", published: false }] });
  expect(github.requests.filter((path) => path.startsWith("/raw/")).every((path) => path.includes(`/${commitA}/`))).toBe(true);
  expect(github.requests.some((path) => path.endsWith("run.sh"))).toBe(false);
  expect((await platform.admin.get(`/api/admin/skill-sources/${source.id}`).expect(200)).body.skills).toEqual(result.body.skills);
});

it("reports ambiguous URL splits and lets the administrator explicitly choose ref and subpath", async () => {
  github = await startGitHubSource({ "foo/catalog/skills/other/SKILL.md": skillMarkdown("other"), "catalog/skills/chosen/SKILL.md": skillMarkdown("chosen") });
  github.refs.set("feature", commitA); github.refs.set("feature/foo", commitA);
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const url = "https://github.com/example/workflows/tree/feature/foo/catalog";
  const ambiguous = (await platform.admin.post("/api/admin/skill-sources").send({ url })).body.source;
  expect((await platform.admin.post(`/api/admin/skill-sources/${ambiguous.id}/refresh`).expect(200)).body.source).toMatchObject({ status: "error", errorCode: "ambiguous_source", commitSha: null });
  const chosen = (await platform.admin.post("/api/admin/skill-sources").send({ url, ref: "feature/foo", subpath: "catalog" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${chosen.id}/refresh`).expect(200);
  expect(result.body.source.status).toBe("ready");
  expect(result.body.skills).toEqual([expect.objectContaining({ name: "chosen", repoRelativeDir: "catalog/skills/chosen" })]);
});

it("expands truncated GitHub trees before publishing a complete discovery snapshot", async () => {
  github = await startGitHubSource({ "skills/a/SKILL.md": skillMarkdown("alpha"), "skills/b/SKILL.md": skillMarkdown("beta") });
  github.truncated = true;
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.source.status).toBe("ready");
  expect(result.body.skills.map((skill: { name: string }) => skill.name)).toEqual(["alpha", "beta"]);
});

it("keeps the last complete snapshot when candidate reads fail or GitHub rate limits a refresh", async () => {
  github = await startGitHubSource({ "skills/review/SKILL.md": skillMarkdown("original") });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const original = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  github.commits.set(commitB, { "skills/review/SKILL.md": skillMarkdown("updated") }); github.refs.set("main", commitB);
  github.failures.set(`/raw/example/workflows/${commitB}/skills/review/SKILL.md`, 503);
  const failed = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  expect(failed.source).toMatchObject({ status: "incomplete", commitSha: commitA, parsedAt: original.source.parsedAt });
  expect(failed.skills).toEqual(original.skills);
  github.failures.set("/api/repos/example/workflows", 403);
  const limited = (await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200)).body;
  expect(limited.source).toMatchObject({ status: "incomplete", errorCode: "rate_limited", commitSha: commitA, parsedAt: original.source.parsedAt });
  expect(limited.skills).toEqual(original.skills);
});

it("resolves slash-containing refs and discovers only the selected subtree", async () => {
  github = await startGitHubSource({ "catalog/skills/review/SKILL.md": skillMarkdown("scoped"), "skills/outside/SKILL.md": skillMarkdown("outside") });
  github.refs.set("feature/foo", commitA);
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows/tree/feature/foo/catalog" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.source).toMatchObject({ ref: "feature/foo", subpath: "catalog", commitSha: commitA });
  expect(result.body.skills).toEqual([expect.objectContaining({ name: "scoped", repoRelativeDir: "catalog/skills/review" })]);
  expect(github.requests.some((path) => path.endsWith("skills/outside/SKILL.md"))).toBe(false);
});

it("discovers agent and manifest containers while excluding locked third-party skills", async () => {
  github = await startGitHubSource({
    "skills-lock.json": JSON.stringify({ version: 2, skills: { "third-party": {} } }),
    ".agents/skills/third-party/SKILL.md": skillMarkdown("third-party"),
    ".agents/skills/own/SKILL.md": skillMarkdown("owned"),
    "skills.sh.json": JSON.stringify({ paths: ["./custom", "bad-container", "../outside"] }),
    "custom/category/tool/SKILL.md": skillMarkdown("custom"), "bad-container/child/SKILL.md": skillMarkdown("ignored-custom"),
    ".claude-plugin/plugin.json": JSON.stringify({ skills: ["./docs/tool"] }), "docs/tool/SKILL.md": skillMarkdown("plugin"),
    ".claude-plugin/marketplace.json": JSON.stringify({ plugins: [{ source: "./plugins/local" }, { source: { source: "github", repo: "other/repo" } }] }),
    "plugins/local/skills/test/SKILL.md": skillMarkdown("marketplace"),
  });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.skills.map((skill: { name: string }) => skill.name).sort()).toEqual(["custom", "marketplace", "owned", "plugin"]);
});

it("falls back to five levels without shadowing descendants when no priority skill exists", async () => {
  github = await startGitHubSource({
    "a/b/SKILL.md": skillMarkdown("fallback-parent"), "a/b/c/d/e/SKILL.md": skillMarkdown("fallback-child"),
    "a/b/c/d/e/f/SKILL.md": skillMarkdown("too-deep"), "a/node_modules/x/SKILL.md": skillMarkdown("ignored"),
  });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.skills.map((skill: { name: string }) => skill.name).sort()).toEqual(["fallback-child", "fallback-parent"]);
});

it("limits root and container depths and preserves shallow path shadowing", async () => {
  github = await startGitHubSource({
    "top/SKILL.md": skillMarkdown("top"), "examples/nested/SKILL.md": skillMarkdown("too-deep-root"),
    "skills/a/b/c/SKILL.md": skillMarkdown("container-three"), "skills/a/b/c/d/SKILL.md": skillMarkdown("shadowed"),
    "skills/deeper/a/b/c/SKILL.md": skillMarkdown("container-four"),
    "skills/invalid/SKILL.md": "---\nname: 1\n---\n", "skills/invalid/child/SKILL.md": skillMarkdown("under-invalid"),
    "node_modules/hidden/SKILL.md": skillMarkdown("ignored"),
  });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.skills.map((skill: { name: string }) => skill.name).sort()).toEqual(["container-three", "top"]);
});

it("skips invalid and internal metadata, sanitizes display text and retains visible warnings", async () => {
  github = await startGitHubSource({
    "SKILL.md": "---\nname: [\n---\n",
    "skills/public/SKILL.md": skillMarkdown("\u001b[31mreview\u001b[0m", "Useful\nreview"),
    "skills/private/SKILL.md": skillMarkdown("hidden", "Hidden", 'metadata:\n  internal: "1"\n'),
    "skills/empty/SKILL.md": skillMarkdown("  ", "Invalid"),
    "skills/lower/skill.md": skillMarkdown("lowercase"),
  });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.skills).toEqual([expect.objectContaining({ name: "review", description: "Useful review" })]);
  expect(result.body.source.warnings.join(" ")).toContain("SKILL.md");
  expect((await platform.admin.get(`/api/admin/skill-sources/${source.id}`)).body.source.warnings).toEqual(result.body.source.warnings);
});

it("returns a root skill alone and avoids reading descendants", async () => {
  github = await startGitHubSource({ "SKILL.md": skillMarkdown("root"), "skills/child/SKILL.md": skillMarkdown("child") });
  platform = await startPlatform({ skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl } });
  const source = (await platform.admin.post("/api/admin/skill-sources").send({ url: "https://github.com/example/workflows" })).body.source;
  const result = await platform.admin.post(`/api/admin/skill-sources/${source.id}/refresh`).expect(200);
  expect(result.body.skills.map((skill: { name: string }) => skill.name)).toEqual(["root"]);
  expect(github.requests.some((path) => path.endsWith("skills/child/SKILL.md"))).toBe(false);
});
