import { afterEach, expect, it } from "vitest";
import { resolve } from "node:path";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });
const command = { executable: process.execPath, args: [resolve("test/fixtures/team-process.mjs")] };

async function createTeam(commands: any, participants = [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }]) {
  platform = await startPlatform({ agents: { commands } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  return (await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "退款设计", goal: "设计退款状态机", hostKind: "codex", participants }).expect(201)).body.discussion.id as string;
}
async function waitTeam(id: string, status = "completed") {
  for (let attempt = 0; attempt < 300; attempt++) {
    const detail = (await platform!.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if ([status, "failed"].includes(detail.discussion.status)) return detail;
    await new Promise(done => setTimeout(done, 10));
  }
  throw new Error("Task did not settle");
}

it("a task waiting for a human decision continues after the user replies", async () => {
  const ask = { ...command, args: [...command.args, "ask"] };
  const id = await createTeam({ codex: ask, claude: ask });
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  expect((await waitTeam(id, "waiting_user")).discussion.status).toBe("waiting_user");
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "需要人工审批" }).expect(201);
  const detail = await waitTeam(id);
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.messages.some((value: any) => value.text.includes("人工审批"))).toBe(true);
});

it("a reply arriving before the host publishes its question cannot leave the task waiting forever", async () => {
  const ask = { ...command, args: [...command.args, "ask", "slow-ask"] };
  const id = await createTeam({ codex: ask, claude: ask });
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  for (let attempt = 0; attempt < 200; attempt++) {
    const detail = (await platform!.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.runs.length) break;
    await new Promise(done => setTimeout(done, 5));
  }
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "需要人工审批" }).expect(201);
  const detail = await waitTeam(id);
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
});

it("an invalid host action is corrected in the same native session without dispatching twice", async () => {
  const correct = { ...command, args: [...command.args, "correct"] };
  const id = await createTeam({ codex: correct, claude: correct });
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const detail = await waitTeam(id);
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.assignments).toHaveLength(1);
  expect(detail.runs[0].status).toBe("failed");
  expect(detail.runs[0].sessionId).toBe(detail.runs[1].sessionId);
  const correction = await platform!.admin.get(`/api/admin/agent-discussions/${id}/runs/${detail.runs[1].id}`).expect(200);
  expect(JSON.parse(correction.body.run.prompt).correction).toContain("JSON");
});

it("a host delegates to one selected worker and continues with its actual report", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, claude: command, pi: { executable: "/unused-agent-must-not-start" } } } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "退款设计", goal: "设计退款状态机", hostKind: "codex", participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }, { kind: "pi", role: "快速判断" }] }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  let detail: any;
  for (let attempt = 0; attempt < 200; attempt++) {
    detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (["completed", "failed"].includes(detail.discussion.status)) break;
    await new Promise(done => setTimeout(done, 10));
  }
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.discussion.hostKind).toBe("codex");
  expect(detail.discussion.result).toContain("Claude 的异步回调审查");
  expect(detail.assignments).toHaveLength(1);
  expect(detail.assignments[0]).toMatchObject({ agent: "claude", status: "completed", task: "检查异步回调和幂等约束" });
  expect(detail.runs.map((run: any) => run.kind)).toEqual(["codex", "claude", "codex"]);
  const worker = await platform.admin.get(`/api/admin/agent-discussions/${id}/runs/${detail.runs[1].id}`).expect(200);
  expect(JSON.parse(worker.body.run.prompt)).toMatchObject({ goal: "设计退款状态机", task: "检查异步回调和幂等约束", plan: "先检查退款状态机，再根据评审修订。" });
});

it("a completed run preserves public analysis and tool inputs and outputs for later inspection", async () => {
  const id = await createTeam({ codex: command, claude: command });
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const detail = await waitTeam(id);
  const run = detail.runs.find((value: any) => value.kind === "claude");
  const response = await platform!.admin.get(`/api/admin/agent-discussions/${id}/runs/${run.id}`).expect(200);
  const events = response.body.events.map((value: any) => ({ type: value.type, ...value.data }));
  expect(events.find((value: any) => value.type === "thinking").text).toBe("核对接口和文件");
  expect(events.find((value: any) => value.type === "tool_call")).toMatchObject({ callId: "read-1", tool: "Read", input: { file_path: "README.md" } });
  expect(events.find((value: any) => value.type === "tool_result")).toMatchObject({ callId: "read-1", output: "仓库说明" });
});

it("a host waits for all invited reviewers and obtains confirmation after revising a disputed plan", async () => {
  const review = { ...command, args: [...command.args, "review"] };
  platform = await startPlatform({ agents: { commands: { codex: review, claude: review, pi: review } } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "退款设计", goal: "设计退款状态机", hostKind: "codex", participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }, { kind: "pi", role: "评审" }] }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  let detail: any;
  for (let attempt = 0; attempt < 250; attempt++) {
    detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.runs.some((run: any) => run.kind === "pi" && run.status === "running")) expect(detail.runs.filter((run: any) => run.role === "host")).toHaveLength(1);
    if (["completed", "failed"].includes(detail.discussion.status)) break;
    await new Promise(done => setTimeout(done, 10));
  }
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.assignments).toHaveLength(3);
  expect(detail.runs.filter((run: any) => run.role === "host")).toHaveLength(3);
  expect(detail.discussion.result).toBe("全员确认异步回调疑问已解决");
});

it("an authorized task reviews first then uses a separate write session and records its delivery", async () => {
  const directory = mkdtempSync(resolve(tmpdir(), "ach-team-write-"));
  try {
    const implement = { ...command, args: [...command.args, "implement"] };
    platform = await startPlatform({ agents: { commands: { codex: implement, claude: implement } } });
    const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: directory }).expect(201);
    const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id, mode: "workspace_write",
      title: "退款交付", goal: "设计并实施退款状态机", participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }] }).expect(201);
    const id = created.body.discussion.id;
    await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
    const detail = await waitTeam(id);
    expect(detail.discussion.status, detail.discussion.error).toBe("completed");
    expect(readFileSync(resolve(directory, "delivery.md"), "utf8")).toContain("异步回调需幂等");
    const workerRuns = detail.runs.filter((run: any) => run.role === "worker");
    expect(workerRuns.map((run: any) => run.mode)).toEqual(["readonly", "workspace_write"]);
    expect(workerRuns[0].sessionId).not.toBe(workerRuns[1].sessionId);
    const delivery = await platform.admin.get(`/api/admin/agent-discussions/${id}/runs/${workerRuns[1].id}`).expect(200);
    expect(JSON.parse(delivery.body.run.changes).after.git).toBe(false);
  } finally { await platform?.close(); platform = undefined; rmSync(directory, { recursive: true, force: true }); }
});

it("a targeted addition waits for its worker's next turn and is answered before the host finishes", async () => {
  const target = { ...command, args: [...command.args, "target"] };
  const id = await createTeam({ codex: target, claude: target });
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  for (let attempt = 0; attempt < 200; attempt++) {
    const detail = (await platform!.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.runs.some((run: any) => run.kind === "claude" && run.status === "running")) break;
    await new Promise(done => setTimeout(done, 5));
  }
  await platform!.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "ONLY-CLAUDE 请补充异步回调说明", recipient: "claude" }).expect(201);
  const detail = await waitTeam(id);
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.discussion.result).toContain("定向补充已处理");
  expect(detail.messages.find((value: any) => value.sender === "user")).toMatchObject({ recipient: "claude", inputStatus: "responded" });
  const workerRuns = detail.runs.filter((run: any) => run.kind === "claude");
  expect(workerRuns).toHaveLength(2);
  const response = await platform!.admin.get(`/api/admin/agent-discussions/${id}/runs/${workerRuns[1].id}`).expect(200);
  expect(JSON.parse(response.body.run.prompt).inputs[0].text).toContain("ONLY-CLAUDE");
});

it("a supported native turn receives targeted guidance without creating another worker run", async () => {
  const steer = { ...command, args: [...command.args, "steer"] };
  platform = await startPlatform({ agents: { commands: { claude: steer, codex: steer } } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id, hostKind: "claude",
    title: "退款设计", goal: "设计退款状态机", participants: [{ kind: "claude", role: "主持" }, { kind: "codex", role: "评审" }] }).expect(201);
  const id = created.body.discussion.id;
  for (await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);;) {
    const detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    if (detail.runs.some((run: any) => run.kind === "codex" && run.status === "running")) break;
    await new Promise(done => setTimeout(done, 5));
  }
  await platform.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "STEER-API 请说明异步回调", recipient: "codex" }).expect(201);
  const detail = await waitTeam(id);
  expect(detail.discussion.status, detail.discussion.error).toBe("completed");
  expect(detail.runs.filter((run: any) => run.kind === "codex")).toHaveLength(1);
  expect(detail.messages.find((value: any) => value.sender === "user").inputStatus).toBe("responded");
  expect(detail.messages.find((value: any) => value.sender === "codex").text).toContain("STEER-API");
});

it("a failed implementation preserves user changes and records its Git baseline and resulting files", async () => {
  const directory = mkdtempSync(resolve(tmpdir(), "ach-team-git-"));
  try {
    const git = (args: string[]) => execFileSync("git", args, { cwd: directory, stdio: "pipe" });
    git(["init"]); git(["config", "user.name", "Fixture"]); git(["config", "user.email", "fixture@example.invalid"]);
    writeFileSync(resolve(directory, "existing.md"), "ORIGINAL\n"); git(["add", "."]); git(["commit", "-m", "fixture baseline"]);
    writeFileSync(resolve(directory, "existing.md"), "USER-EDIT\n");
    const implement = { ...command, args: [...command.args, "implement", "write-fail"] };
    platform = await startPlatform({ agents: { commands: { codex: implement, claude: implement } } });
    const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: directory }).expect(201);
    const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id, mode: "workspace_write",
      title: "退款交付", goal: "设计并实施退款状态机", participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }] }).expect(201);
    const id = created.body.discussion.id;
    await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
    const detail = await waitTeam(id, "failed");
    expect(detail.discussion.status).toBe("failed");
    expect(readFileSync(resolve(directory, "existing.md"), "utf8")).toBe("USER-EDIT\n");
    expect(readFileSync(resolve(directory, "delivery.md"), "utf8")).toContain("异步回调");
    const run = detail.runs.find((value: any) => value.mode === "workspace_write");
    const response = await platform.admin.get(`/api/admin/agent-discussions/${id}/runs/${run.id}`).expect(200);
    const changes = JSON.parse(response.body.run.changes);
    expect(changes.before.patch).toContain("USER-EDIT");
    expect(changes.after.untracked).toContain("delivery.md");
  } finally { await platform?.close(); platform = undefined; rmSync(directory, { recursive: true, force: true }); }
});

it("implementation runs from two tasks cannot overwrite each other's updates in a shared workspace", async () => {
  const directory = mkdtempSync(resolve(tmpdir(), "ach-team-shared-"));
  try {
    writeFileSync(resolve(directory, "shared-count.txt"), "0");
    const counter = { ...command, args: [...command.args, "implement", "counter"] };
    platform = await startPlatform({ agents: { commands: { codex: counter, claude: counter } } });
    const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Shared", path: directory }).expect(201);
    const ids = [];
    for (const title of ["Task A", "Task B"]) ids.push((await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
      mode: "workspace_write", title, goal: "设计并实施退款状态机", participants: [{ kind: "codex", role: "主持" }, { kind: "claude", role: "后端" }] }).expect(201)).body.discussion.id);
    await Promise.all(ids.map(id => platform!.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202)));
    const completed = await Promise.all(ids.map(id => waitTeam(id)));
    expect(completed.every(value => value.discussion.status === "completed")).toBe(true);
    expect(readFileSync(resolve(directory, "shared-count.txt"), "utf8")).toBe("2");
  } finally { await platform?.close(); platform = undefined; rmSync(directory, { recursive: true, force: true }); }
});
