import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, expect, it } from "vitest";

let child: ChildProcess | undefined, directory: string | undefined, controller: AbortController | undefined;
afterEach(async () => {
  controller?.abort(); controller = undefined;
  if (child && child.exitCode === null && child.signalCode === null) { const exited = once(child, "exit"); child.kill("SIGKILL"); await exited; }
  child = undefined;
  if (directory) rmSync(directory, { recursive: true, force: true }); directory = undefined;
});

it("production shutdown closes an open discussion event stream before destroying SQLite", async () => {
  directory = mkdtempSync(resolve(tmpdir(), "ach-agent-shutdown-"));
  const probe = createServer(); probe.listen(0, "127.0.0.1"); await once(probe, "listening");
  const port = (probe.address() as { port: number }).port;
  await new Promise<void>((done) => probe.close(() => done()));
  const base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: process.cwd(), stdio: "pipe", env: { ...process.env,
    API_HOST: "127.0.0.1", API_PORT: String(port), DATABASE_PATH: resolve(directory, "test.sqlite"), ADMIN_USERNAME: "shutdown-admin", ADMIN_PASSWORD: "shutdown-test-password" } });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { ready = (await fetch(`${base}/api/health`)).ok; } catch { /* Wait for startup. */ }
    if (ready) break;
    await new Promise((done) => setTimeout(done, 30));
  }
  expect(ready).toBe(true);
  const login = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "shutdown-admin", password: "shutdown-test-password" }) });
  const headers = { Cookie: login.headers.get("set-cookie")!.split(";")[0], "Content-Type": "application/json" };
  const workspace = await (await fetch(`${base}/api/admin/agent-workspaces`, { method: "POST", headers, body: JSON.stringify({ name: "Test", path: directory }) })).json();
  const created = await (await fetch(`${base}/api/admin/agent-discussions`, { method: "POST", headers, body: JSON.stringify({ workspaceId: workspace.workspace.id, title: "Shutdown", goal: "Discuss", participants: [{ kind: "codex", role: "Design" }, { kind: "pi", role: "Review" }] }) })).json();
  controller = new AbortController();
  const events = await fetch(`${base}/api/admin/agent-discussions/${created.discussion.id}/events`, { headers, signal: controller.signal });
  expect(events.status).toBe(200);
  const exited = once(child, "exit"); child.kill("SIGTERM");
  let timer: NodeJS.Timeout;
  const result = await Promise.race([exited.then(([code]) => code), new Promise<string>((done) => { timer = setTimeout(() => done("timeout"), 1500); })]);
  clearTimeout(timer!);
  expect(result).toBe(0);
});
