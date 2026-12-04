import { afterEach, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import request from "supertest";
import { startAgent, defaultAgentCommand, type AgentSession } from "../../src/modules/agents/session.js";
import { buildTeamPrompt, DEFAULT_ROLE, promptInjectionInfo } from "../../src/modules/agents/team-prompt.js";
import { startPlatform } from "../fixtures/platform.js";

const cleanups: Array<() => Promise<void>> = [];
let session: AgentSession | undefined;
afterEach(async () => {
  await session?.close();
  session = undefined;
  while (cleanups.length) await cleanups.pop()!();
});

const fixtureCmd = { executable: process.execPath, args: [resolve("test/fixtures/agent-process.mjs")] };
const mentionFixture = (kind: string, scenario: string) => ({
  executable: process.execPath,
  args: [resolve("test/fixtures/mention-process.mjs"), kind, scenario],
});

const waitFor = async (fn: () => Promise<any>, predicate: (value: any) => boolean, timeoutMs = 4000) => {
  const started = Date.now();
  let last: any;
  while (Date.now() - started < timeoutMs) {
    last = await fn();
    if (predicate(last)) return last;
    await new Promise(done => setTimeout(done, 25));
  }
  throw new Error(`Timed out waiting for condition. Last=${JSON.stringify(last?.discussion ?? last)}`);
};

it("builds four-part team prompt with default general software engineer role, additive custom prompt, and dynamic team context", () => {
  const single = buildTeamPrompt({
    kind: "claude",
    workspacePath: "/tmp/demo",
    title: "单人排查",
    members: [{ kind: "claude", role: "", prompt: "请优先检查日志" }],
  });
  expect(single.sections.agentIdentity).toContain(DEFAULT_ROLE);
  expect(single.sections.teamProtocol).toContain("团队");
  expect(single.sections.teamProtocol).toContain("严格区分「唤醒」与「提及」");
  expect(single.sections.collaborationProtocol).toContain("验收标准");
  expect(single.sections.collaborationProtocol).toContain("不包含任何 @同事");
  expect(single.sections.teamContext).toContain("仅你一位成员");
  expect(single.sections.additionalInstructions).toContain("请优先检查日志");
  expect(single.prompt.indexOf("## Additional Instructions")).toBeGreaterThan(single.prompt.indexOf("## Team Protocol"));

  // Dynamic Team Context update when members change
  const teamV1 = buildTeamPrompt({
    kind: "claude",
    workspacePath: "/tmp/demo",
    title: "多人协作",
    members: [
      { kind: "claude", role: "后端与架构工程师" },
      { kind: "codex", role: "前端与交互工程师" },
    ],
  });
  expect(teamV1.sections.teamContext).toContain("@codex");
  expect(teamV1.sections.teamContext).not.toContain("@pi");

  const teamV2 = buildTeamPrompt({
    kind: "claude",
    workspacePath: "/tmp/demo",
    title: "多人协作",
    members: [
      { kind: "claude", role: "后端与架构工程师" },
      { kind: "codex", role: "前端与交互工程师" },
      { kind: "pi", role: "测试与质量工程师" },
    ],
  });
  expect(teamV2.sections.teamContext).toContain("@pi");
  expect(teamV2.sections.teamContext).toContain("测试与质量工程师");
});

it("marks Antigravity explicitly as bootstrap_context rather than native system prompt", () => {
  expect(promptInjectionInfo("claude").isNativeSystemPrompt).toBe(true);
  expect(promptInjectionInfo("codex").isNativeSystemPrompt).toBe(true);
  expect(promptInjectionInfo("pi").isNativeSystemPrompt).toBe(true);
  const agy = promptInjectionInfo("antigravity");
  expect(agy.injectionMode).toBe("bootstrap_context");
  expect(agy.isNativeSystemPrompt).toBe(false);
  expect(agy.injectionLabel).toContain("Bootstrap Context");
});

it("defaultAgentCommand passes native append-system-prompt flags for claude and pi without breaking permissions", () => {
  const claude = defaultAgentCommand("claude", "s1", undefined, "full_auto", "TEAM-PROMPT-X");
  expect(claude.args).toContain("--append-system-prompt");
  expect(claude.args).toContain("TEAM-PROMPT-X");
  expect(claude.args).toContain("--system-prompt-snapshot");
  expect(claude.args).toContain("off");
  expect(claude.args).toContain("--dangerously-skip-permissions");

  const pi = defaultAgentCommand("pi", "s1", undefined, "full_auto", "TEAM-PROMPT-Y");
  expect(pi.args).toContain("--append-system-prompt");
  expect(pi.args).toContain("TEAM-PROMPT-Y");
});

it.each(["claude", "pi"] as const)("%s injects team systemPrompt on both fresh and resumed sessions without duplicating user prompt", async (kind) => {
  const dir = mkdtempSync(resolve(tmpdir(), `ach-prompt-${kind}-`));
  const cmd = { ...fixtureCmd, args: [...fixtureCmd.args, "persist"] };
  try {
    session = await startAgent(kind, dir, { commands: { [kind]: cmd }, systemPrompt: "TEAM-PROMPT-V1" });
    const fresh = JSON.parse(await session.run("CheckSystemPrompt"));
    expect(fresh.cliSystemPrompt).toBe("TEAM-PROMPT-V1");
    expect(fresh.prompt).toBe("CheckSystemPrompt");
    await session.run("Remember KEEP-1");
    const id = session.id;
    await session.close();

    session = await startAgent(kind, dir, { commands: { [kind]: cmd }, resumeSessionId: id, systemPrompt: "TEAM-PROMPT-V2" });
    const resumed = JSON.parse(await session.run("CheckSystemPrompt"));
    expect(session.resumed).toBe(true);
    expect(resumed.cliSystemPrompt).toBe("TEAM-PROMPT-V2");
    expect(resumed.prompt).toBe("CheckSystemPrompt");
  } finally {
    await session?.close();
    session = undefined;
    rmSync(dir, { recursive: true, force: true });
  }
});

it("Codex injects developerInstructions on both thread/start and thread/resume without overwriting baseInstructions", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "ach-prompt-codex-"));
  const cmd = { ...fixtureCmd, args: [...fixtureCmd.args, "persist"] };
  try {
    session = await startAgent("codex", dir, { commands: { codex: cmd }, permissionMode: "full_auto", systemPrompt: "CODEX-TEAM-V1" });
    const startParams = JSON.parse(await session.run("CheckThreadParams"));
    expect(startParams.developerInstructions).toBe("CODEX-TEAM-V1");
    expect(startParams.baseInstructions).toBeUndefined();
    expect(startParams.sandbox).toBe("danger-full-access");
    await session.run("Remember CODEX-PERSIST");
    const id = session.id;
    await session.close();

    session = await startAgent("codex", dir, { commands: { codex: cmd }, resumeSessionId: id, systemPrompt: "CODEX-TEAM-V2" });
    expect(session.resumed).toBe(true);
    const resumeParams = JSON.parse(await session.run("CheckThreadParams"));
    expect(resumeParams.developerInstructions).toBe("CODEX-TEAM-V2");
    expect(resumeParams.baseInstructions).toBeUndefined();
  } finally {
    await session?.close();
    session = undefined;
    rmSync(dir, { recursive: true, force: true });
  }
});

it("Antigravity injects Bootstrap Context once on fresh session and does not duplicate on subsequent turns or resume", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "ach-prompt-agy-"));
  const cmd = { ...fixtureCmd, args: [...fixtureCmd.args, "persist"] };
  try {
    session = await startAgent("antigravity", dir, { commands: { antigravity: cmd }, systemPrompt: "AGY-TEAM-V1" });
    const first = await session.run("EchoPrompt-1");
    expect(first).toContain("<team_bootstrap_context>");
    expect(first).toContain("AGY-TEAM-V1");
    expect(first).toContain("EchoPrompt-1");

    const second = await session.run("EchoPrompt-2");
    expect(second).toBe("EchoPrompt-2");
    expect(second).not.toContain("<team_bootstrap_context>");

    await session.run("Remember AGY-PERSIST");
    const id = session.id;
    await session.close();

    session = await startAgent("antigravity", dir, { commands: { antigravity: cmd }, resumeSessionId: id, systemPrompt: "AGY-TEAM-V1" });
    expect(session.resumed).toBe(true);
    const resumedTurn = await session.run("EchoPrompt-3");
    expect(resumedTurn).toBe("EchoPrompt-3");
    expect(resumedTurn).not.toContain("<team_bootstrap_context>");
  } finally {
    await session?.close();
    session = undefined;
    rmSync(dir, { recursive: true, force: true });
  }
});

it("serves prompt preview from the same builder and enforces @claude -> @codex -> @pi handoff and group boundary", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-team-e2e-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        claude: mentionFixture("claude", "team-v1-chain"),
        codex: mentionFixture("codex", "team-v1-chain"),
        pi: mentionFixture("pi", "team-v1-chain"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "team-proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "用户认证重构",
    participants: [
      { kind: "claude", role: "后端与架构工程师", prompt: "优先保证接口向后兼容" },
      { kind: "codex", role: "全栈开发工程师" },
      { kind: "pi", role: "测试与质量工程师" },
    ],
    hostKind: "claude",
    collaborationMode: "direct",
  }).expect(201);
  const id = created.body.discussion.id;

  // Prompt preview endpoint returns exact structured prompt + injection mode
  const preview = await request(platform.app).get(`/api/agent-discussions/${id}/agents/claude/prompt`).expect(200);
  expect(preview.body.injectionMode).toBe("native_append_system_prompt");
  expect(preview.body.isNativeSystemPrompt).toBe(true);
  expect(preview.body.prompt).toContain("后端与架构工程师");
  expect(preview.body.prompt).toContain("@codex");
  expect(preview.body.prompt).toContain("@pi");
  expect(preview.body.prompt).toContain("优先保证接口向后兼容");
  expect(preview.body.prompt).not.toContain("@antigravity");

  // User @claude -> Claude hands off to @codex -> Codex hands off to @pi -> Pi mentions outsider @antigravity (ignored!)
  await request(platform.app).post(`/api/agent-discussions/${id}/messages`).send({ text: "@claude 请主导认证模块设计并协调落地" }).expect(201);

  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 4,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["user", "claude", "codex", "pi"]);

  // Verify Claude, Codex, Pi each received handoff details cleanly and antigravity was never invoked
  const codexSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-codex.json"), "utf8"));
  expect(codexSeen.seenPrompts[0]).toContain("验收标准");
  const piSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-pi.json"), "utf8"));
  expect(piSeen.seenPrompts[0]).toContain("Codex 已完成核心实现");
});

it("wakes only @claude when user mentions @claude and does not wake unmentioned members", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-team-only-claude-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        claude: mentionFixture("claude", "claude-only"),
        codex: mentionFixture("codex", "claude-only"),
        pi: mentionFixture("pi", "claude-only"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "only-proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "仅唤醒 Claude",
    participants: [
      { kind: "codex", role: "通用软件工程师" },
      { kind: "claude", role: "通用软件工程师" },
      { kind: "pi", role: "通用软件工程师" },
    ],
    hostKind: "codex",
    collaborationMode: "direct",
  }).expect(201);
  const id = created.body.discussion.id;

  await request(platform.app).post(`/api/agent-discussions/${id}/messages`).send({ text: "@claude 帮我快速检查一下配置" }).expect(201);
  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 2,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["user", "claude"]);
  expect(detail.runs.map((r: any) => r.kind)).toEqual(["claude"]);
});

it("supports task-level protocol preview and overrides without mutating global defaults", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-task-override-"));
  const platform = await startPlatform({
    agents: { commands: { claude: mentionFixture("claude", "claude-only") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "override-proj", path: workspaceDir }).expect(201);
  const defaults = await request(platform.app).get("/api/agent-discussions/prompt-defaults").expect(200);
  expect(defaults.body.teamProtocol).toContain("## Team Protocol");
  expect(defaults.body.collaborationProtocol).toContain("## Collaboration Protocol");

  const customTeam = "## Team Protocol\n- 本任务专用团队规则：所有结论需附带代码行号。";
  const prePreview = await request(platform.app).post("/api/agent-discussions/prompt-preview").send({
    workspaceId: ws.body.workspace.id,
    title: "任务级定制",
    kind: "claude",
    participants: [{ kind: "claude", role: "后端与架构工程师" }],
    teamProtocol: customTeam,
  }).expect(200);
  expect(prePreview.body.prompt).toContain("本任务专用团队规则：所有结论需附带代码行号");

  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "任务级定制",
    participants: [{ kind: "claude", role: "后端与架构工程师" }],
    teamProtocol: customTeam,
  }).expect(201);
  const postPreview = await request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}/agents/claude/prompt`).expect(200);
  expect(postPreview.body.prompt).toBe(prePreview.body.prompt);

  // Global defaults remain untouched
  const defaultsAfter = await request(platform.app).get("/api/agent-discussions/prompt-defaults").expect(200);
  expect(defaultsAfter.body.teamProtocol).toBe(defaults.body.teamProtocol);
});
