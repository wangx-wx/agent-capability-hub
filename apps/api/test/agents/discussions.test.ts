import { afterEach, expect, it } from "vitest";
import { resolve } from "node:path";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });
const command = { executable: process.execPath, args: [resolve("test/fixtures/agent-process.mjs")] };
async function draft() {
  const workspace = await platform!.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  return (await platform!.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "Discussion", goal: "Design", participants: [{ kind: "codex", role: "Design" }, { kind: "pi", role: "Review" }] }).expect(201)).body.discussion.id as string;
}

async function waitFor(id: string, status: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const response = await platform!.admin.get(`/api/admin/agent-discussions/${id}`).expect(200);
    if (response.body.discussion.status === status) return response.body;
    if (response.body.discussion.status === "failed") throw new Error(response.body.discussion.error);
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error(`Discussion did not reach ${status}`);
}

it("agents automatically read and respond to each other's proposals before publishing a final plan", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } });
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Project", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "Refund design", goal: "设计退款架构", background: "需要防止重复退款", participants: [{ kind: "codex", role: "技术设计" }, { kind: "pi", role: "独立审查" }] }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  const detail = await waitFor(id, "completed");
  expect(detail.messages).toHaveLength(7);
  expect(detail.messages.filter((message: any) => message.stage === 2).map((message: any) => message.text)).toEqual(["回应提案：需要处理异步回调。", "回应提案：需要处理异步回调。"]);
  expect(detail.messages.filter((message: any) => message.stage === 3).every((message: any) => message.text.includes("异步回调"))).toBe(true);
  const review = detail.messages.find((message: any) => message.stage === 2);
  const peerProposal = detail.messages.find((message: any) => message.stage === 1 && message.sender !== review.sender);
  expect(review.replyTo).toContain(peerProposal.id);
  expect(detail.discussion.result).toBe("最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。");
});

it("concurrent start requests cannot create duplicate agent runs", async () => {
  platform = await startPlatform({ agents: { commands: { codex: command, pi: command } } });
  const id = await draft();
  const responses = await Promise.all([platform.admin.post(`/api/admin/agent-discussions/${id}/start`), platform.admin.post(`/api/admin/agent-discussions/${id}/start`)]);
  expect(responses.map((response) => response.status).sort()).toEqual([202, 409]);
  const detail = await waitFor(id, "completed");
  expect(detail.messages).toHaveLength(7);
});

it("administrator can cancel while a native agent is still starting", async () => {
  platform = await startPlatform({ agents: { commands: { codex: { ...command, args: [...command.args, "stall"] }, pi: command }, timeoutMs: 5000 } });
  const id = await draft();
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  await platform.admin.post(`/api/admin/agent-discussions/${id}/cancel`).expect(202);
  const detail = await waitFor(id, "cancelled");
  expect(detail.messages).toEqual([]);
  expect(detail.members.every((member: any) => member.status === "stopped")).toBe(true);
});
