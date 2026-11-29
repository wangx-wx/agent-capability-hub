import { afterEach, expect, it } from "vitest";
import { startPlatform } from "../fixtures/platform.js";

let platform: Awaited<ReturnType<typeof startPlatform>> | undefined;
afterEach(async () => { await platform?.close(); platform = undefined; });

it("a browser receives persisted discussion snapshots and user input through the authenticated event stream", async () => {
  platform = await startPlatform();
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Workspace", path: process.cwd() }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "Events", goal: "Discuss", participants: [{ kind: "codex", role: "Design" }, { kind: "pi", role: "Review" }] }).expect(201);
  const id = created.body.discussion.id;
  const login = await fetch(new URL("/api/auth/login", platform.url), { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "root", password: "administrator password" }) });
  const controller = new AbortController();
  const response = await fetch(new URL(`/api/admin/agent-discussions/${id}/events`, platform.url), {
    headers: { Cookie: login.headers.get("set-cookie")!.split(";")[0] }, signal: controller.signal });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const reader = response.body!.getReader();
  try {
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('"status":"draft"');
    await platform.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "New shared requirement" }).expect(201);
    const next = await reader.read();
    const increment = new TextDecoder().decode(next.value);
    expect(increment).toContain("New shared requirement");
    expect(increment).toContain("event: run-event");
    expect(increment).not.toContain("event: snapshot");
    const cursor = /id: (\d+)/.exec(increment)![1];
    controller.abort(); await reader.cancel().catch(() => undefined);
    await platform.admin.post(`/api/admin/agent-discussions/${id}/messages`).send({ text: "Only replay the later input" }).expect(201);
    const replayController = new AbortController();
    const replay = await fetch(new URL(`/api/admin/agent-discussions/${id}/events`, platform.url), {
      headers: { Cookie: login.headers.get("set-cookie")!.split(";")[0], "Last-Event-ID": cursor }, signal: replayController.signal });
    const replayReader = replay.body!.getReader();
    try {
      const text = new TextDecoder().decode((await replayReader.read()).value);
      expect(text).toContain("Only replay the later input");
      expect(text).not.toContain("New shared requirement");
      expect(text).not.toContain("event: snapshot");
    } finally { replayController.abort(); await replayReader.cancel().catch(() => undefined); }
  } finally { controller.abort(); await reader.cancel().catch(() => undefined); }
});
