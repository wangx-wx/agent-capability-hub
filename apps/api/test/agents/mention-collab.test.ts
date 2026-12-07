import { afterEach, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import request from "supertest";
import { startPlatform } from "../fixtures/platform.js";
import { createDatabase } from "../../src/database/client.js";
import { parseMentions, stripMentionsForAgent } from "../../src/modules/agents/mentions.js";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

const fixture = (kind: string, scenario: string) => ({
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

it("parseMentions extracts valid member mentions while ignoring code blocks, emails, and self", () => {
  const text = [
    "先忽略代码里的 `@pi` 和 email@claude.com：",
    "```ts",
    "// @claude 不应触发",
    "const x = '@pi';",
    "```",
    "请 @pi 先改一下，然后再让 @codex 和 @pi 复核，@antigravity 未加入。",
  ].join("\n");
  expect(parseMentions(text, ["codex", "pi", "claude"], "codex")).toEqual(["pi"]);
  expect(parseMentions("交给 @PI，再给 @Claude。", ["codex", "pi", "claude"], "codex")).toEqual(["pi", "claude"]);
});

it("allows a single agent to complete a task naturally without JSON protocol and writes zero agent_run_events", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-mention-single-"));
  const database = createDatabase(":memory:");
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "single") }, timeoutMs: 3000 },
  }, database);
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "单人任务",
    goal: "写一个鳄鱼骑自行车 SVG",
    participants: [{ kind: "codex", role: "全栈", prompt: "CUSTOM-PROMPT-SINGLE" }],
    hostKind: "codex",
    collaborationMode: "leader",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length >= 1,
  );
  expect(detail.messages[0].text).toContain("单人完成");
  const seen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-codex.json"), "utf8"));
  expect(seen.systemPrompt).toContain("CUSTOM-PROMPT-SINGLE");

  const eventCount = await database.selectFrom("agent_run_events").select(({ fn }) => fn.countAll().as("c")).executeTakeFirstOrThrow();
  expect(Number(eventCount.c)).toBe(0);
});

it("relays @mentions in leader mode with incremental final-only context and returns to leader", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-mention-leader-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "leader-relay"), pi: fixture("pi", "leader-relay") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "队长接力",
    goal: "实现鳄鱼骑自行车",
    participants: [
      { kind: "codex", role: "主理人", prompt: "你是主理人" },
      { kind: "pi", role: "前端", prompt: "你是前端" },
    ],
    hostKind: "codex",
    collaborationMode: "leader",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 3,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["codex", "pi", "codex"]);

  const piSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-pi.json"), "utf8"));
  expect(piSeen.seenPrompts[0]).toContain("[codex]: 我先拆一下，请 pi 实现动画模块。");
  expect(piSeen.seenPrompts[0]).not.toContain("@pi 实现动画模块");
  expect(piSeen.seenPrompts[0]).not.toContain("SECRET-THINKING-CODEX");

  const codexSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-codex.json"), "utf8"));
  expect(codexSeen.turnCount).toBe(2);
  expect(codexSeen.seenPrompts[1]).toContain("[pi]: Pi 已完成动画模块实现。");
  expect(codexSeen.seenPrompts[1]).not.toContain("SECRET-THINKING-PI");
});

it("stops naturally in direct mode when member does not @mention anyone", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-mention-direct-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "direct-stop"), pi: fixture("pi", "direct-stop") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "自由接力",
    goal: "做完就停",
    participants: [{ kind: "codex", role: "主理人" }, { kind: "pi", role: "前端" }],
    hostKind: "codex",
    collaborationMode: "direct",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 2,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["codex", "pi"]);
});

it("pauses at 6 relay steps and resumes when user calls continue", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-mention-limit-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "pingpong"), pi: fixture("pi", "pingpong") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "接力上限",
    goal: "测试6步暂停",
    participants: [{ kind: "codex", role: "A" }, { kind: "pi", role: "B" }],
    hostKind: "codex",
    collaborationMode: "direct",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const paused = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_continue",
  );
  expect(paused.messages).toHaveLength(6);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/continue`).expect(202);
  const pausedAgain = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_continue" && body.messages.length === 12,
  );
  expect(pausedAgain.messages).toHaveLength(12);
});

it("exposes native approval requests over API and resumes agent after user allows", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-mention-approval-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "approval") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "权限审批",
    goal: "测试工作区外审批",
    participants: [{ kind: "codex", role: "执行者" }],
    hostKind: "codex",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const waiting = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => Array.isArray(body.approvals) && body.approvals.length === 1,
  );
  expect(waiting.approvals[0].command).toBe("ls /tmp");

  await request(platform.app)
    .post(`/api/agent-discussions/${created.body.discussion.id}/approvals/${waiting.approvals[0].id}`)
    .send({ decision: "allow" })
    .expect(200);

  const finished = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 1,
  );
  expect(finished.messages[0].text).toContain("审批后任务已完成");
  expect(finished.approvals).toEqual([]);
});

it("persists task permissionMode with full_auto default and validates invalid values", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-perm-mode-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "single") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);

  const defaultTask = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "默认全自动",
    goal: "测试默认权限",
    participants: [{ kind: "codex", role: "执行者" }],
  }).expect(201);
  expect(defaultTask.body.discussion.permissionMode).toBe("full_auto");

  const approvalTask = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "工作区审批",
    goal: "测试审批模式",
    participants: [{ kind: "codex", role: "执行者" }],
    permissionMode: "workspace_approval",
  }).expect(201);
  expect(approvalTask.body.discussion.permissionMode).toBe("workspace_approval");

  await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "非法模式",
    goal: "应报错",
    participants: [{ kind: "codex", role: "执行者" }],
    permissionMode: "invalid_mode",
  }).expect(400);
});

it("auto-approves subsequent identical tool approvals after allow_session", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-allow-session-"));
  const platform = await startPlatform({
    agents: { commands: { codex: fixture("codex", "double-approval") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "同类放行",
    goal: "测试 allow_session",
    participants: [{ kind: "codex", role: "执行者" }],
    permissionMode: "workspace_approval",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const waiting = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => Array.isArray(body.approvals) && body.approvals.length === 1,
  );

  await request(platform.app)
    .post(`/api/agent-discussions/${created.body.discussion.id}/approvals/${waiting.approvals[0].id}`)
    .send({ decision: "allow_session" })
    .expect(200);

  const finished = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 1,
  );
  expect(finished.messages[0].text).toContain("审批后任务已完成");
  expect(finished.approvals).toEqual([]);
});

it("stripMentionsForAgent removes @agent noise while preserving code blocks and readability", () => {
  const members = ["codex", "pi", "claude"];
  expect(stripMentionsForAgent("@pi 帮我看下样式", members)).toBe("帮我看下样式");
  expect(stripMentionsForAgent("我做好了，请 @claude 复核一下 `@pi` 代码", members)).toBe("我做好了，请 claude 复核一下 `@pi` 代码");
});

it("syncs full group-chat mainline on first wakeup and incremental unseen messages on resumed turns", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-group-chat-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        codex: fixture("codex", "group-relay"),
        pi: fixture("pi", "group-relay"),
        claude: fixture("claude", "group-relay"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "三人工作群聊",
    goal: "协同开发动画与接口",
    participants: [
      { kind: "codex", role: "主理人" },
      { kind: "pi", role: "前端" },
      { kind: "claude", role: "后端" },
    ],
    hostKind: "codex",
    collaborationMode: "direct",
  }).expect(201);

  await request(platform.app).post(`/api/agent-discussions/${created.body.discussion.id}/start`).expect(202);
  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 4,
  );
  expect(detail.messages.map((m: any) => m.sender)).toEqual(["codex", "pi", "claude", "codex"]);

  // Claude is woken up on turn 3 (first time): must see BOTH codex and pi from the group chat, with @ stripped.
  const claudeSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-claude.json"), "utf8"));
  expect(claudeSeen.seenPrompts[0]).toContain("[codex]: Codex 第一步完成，请 pi 实现动画模块。");
  expect(claudeSeen.seenPrompts[0]).toContain("[pi]: Pi 动画模块已完成，请 claude 补齐接口校验。");
  expect(claudeSeen.seenPrompts[0]).not.toContain("SECRET-THINKING");

  // Codex is resumed on turn 4: must see incremental unseen messages (pi + claude), without repeating codex turn 1.
  const codexSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-codex.json"), "utf8"));
  expect(codexSeen.turnCount).toBe(2);
  expect(codexSeen.seenPrompts[1]).toContain("[pi]: Pi 动画模块已完成，请 claude 补齐接口校验。");
  expect(codexSeen.seenPrompts[1]).toContain("[claude]: Claude 接口校验已完成，请 codex 最终汇总。");
  expect(codexSeen.seenPrompts[1]).not.toContain("Codex 第一步完成");
});

it("allows creating a task with title only and dispatching work directly via group chat message", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-title-only-"));
  const platform = await startPlatform({
    agents: { commands: { pi: fixture("pi", "single") }, timeoutMs: 3000 },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "群聊即时任务",
    participants: [{ kind: "pi", role: "开发" }],
    collaborationMode: "direct",
  }).expect(201);
  expect(created.body.discussion).not.toHaveProperty("goal");
  expect(created.body.discussion).not.toHaveProperty("background");

  await request(platform.app)
    .post(`/api/agent-discussions/${created.body.discussion.id}/messages`)
    .send({ text: "@pi 帮我实现一个极简计数器" })
    .expect(201);

  const detail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${created.body.discussion.id}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 2,
  );
  expect(detail.messages[1].sender).toBe("pi");
  const piSeen = JSON.parse(readFileSync(resolve(workspaceDir, ".mention-seen-pi.json"), "utf8"));
  expect(piSeen.seenPrompts[0]).toContain("[用户 -> pi]: 帮我实现一个极简计数器");
  expect(piSeen.seenPrompts[0]).not.toContain("目标：");
});

it("marks failed user inputs as failed so a later @mention to another member wakes that member directly", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-failed-input-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        codex: fixture("codex", "fail-turn"),
        antigravity: fixture("antigravity", "single"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "失败消息不抢跑",
    participants: [
      { kind: "codex", role: "开发" },
      { kind: "antigravity", role: "产品" },
    ],
    hostKind: "antigravity",
    collaborationMode: "direct",
  }).expect(201);
  const discussionId = created.body.discussion.id;

  await request(platform.app)
    .post(`/api/agent-discussions/${discussionId}/messages`)
    .send({ text: "@codex go on" })
    .expect(201);

  const afterFail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${discussionId}`).then(r => r.body),
    (body) => body.discussion.status === "failed",
  );
  expect(afterFail.messages).toHaveLength(1);
  expect(afterFail.messages[0].inputStatus).toBe("failed");

  await request(platform.app)
    .post(`/api/agent-discussions/${discussionId}/messages`)
    .send({ text: "@antigravity 你直接输出最终 PRD codex的状态有问题" })
    .expect(201);

  const afterRecover = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${discussionId}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 3,
  );
  expect(afterRecover.runs.map((r: any) => `${r.kind}:${r.status}`)).toEqual([
    "codex:failed",
    "antigravity:completed",
  ]);
  expect(afterRecover.messages[0].inputStatus).toBe("failed");
  expect(afterRecover.messages[1].inputStatus).toBe("responded");
  expect(afterRecover.messages[2].sender).toBe("antigravity");
  expect(afterRecover.messages[2].replyTo).toEqual([afterRecover.messages[1].id]);
});

it("marks queued user inputs as failed when target agent fails during startup", async () => {
  const workspaceDir = mkdtempSync(resolve(tmpdir(), "ach-failed-start-"));
  const platform = await startPlatform({
    agents: {
      commands: {
        codex: fixture("codex", "fail-start"),
        antigravity: fixture("antigravity", "single"),
      },
      timeoutMs: 3000,
    },
  });
  cleanups.push(async () => { await platform.close(); rmSync(workspaceDir, { recursive: true, force: true }); });

  const ws = await request(platform.app).post("/api/agent-workspaces").send({ name: "proj", path: workspaceDir }).expect(201);
  const created = await request(platform.app).post("/api/agent-discussions").send({
    workspaceId: ws.body.workspace.id,
    title: "启动失败不抢跑",
    participants: [
      { kind: "codex", role: "开发" },
      { kind: "antigravity", role: "产品" },
    ],
    hostKind: "antigravity",
    collaborationMode: "direct",
  }).expect(201);
  const discussionId = created.body.discussion.id;

  await request(platform.app)
    .post(`/api/agent-discussions/${discussionId}/messages`)
    .send({ text: "@codex start" })
    .expect(201);

  const afterFail = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${discussionId}`).then(r => r.body),
    (body) => body.discussion.status === "failed",
  );
  expect(afterFail.messages[0].inputStatus).toBe("failed");

  await request(platform.app)
    .post(`/api/agent-discussions/${discussionId}/messages`)
    .send({ text: "@antigravity 直接接管" })
    .expect(201);

  const afterRecover = await waitFor(
    () => request(platform.app).get(`/api/agent-discussions/${discussionId}`).then(r => r.body),
    (body) => body.discussion.status === "waiting_user" && body.messages.length === 3,
  );
  expect(afterRecover.runs.map((r: any) => `${r.kind}:${r.status}`)).toEqual([
    "antigravity:completed",
  ]);
  expect(afterRecover.messages[2].sender).toBe("antigravity");
});
