import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { Router, type Express, type Request } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { ResolveSessionUser } from "../auth/session.js";
import { registerDiscussions } from "./discussion-routes.js";
import type { DiscussionOptions } from "./discussions.js";
import { agentCatalog } from "./catalog.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export function registerAgentRoutes(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveSessionUser, options: DiscussionOptions = {}) {
  const router = Router();
  const localAddress = (value: string) => value === "::1" || /^(::ffff:)?127\./.test(value);
  const canAccess = async (request: Request) => {
    if (request.originalUrl.startsWith("/api/admin/")) return Boolean((await resolveUser(request))?.isAdmin);
    if (!localAddress(request.socket.remoteAddress ?? "")) return false;
    if (request.get("X-Forwarded-For")?.split(",").some(value => !localAddress(value.trim()))) return false;
    const origin = request.get("Origin");
    if (!origin) return true;
    try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname); } catch { return false; }
  };
  router.use(["/agent-workspaces", "/coding-agents", "/agent-discussions"], async (request, response, next) => {
    if (!request.originalUrl.startsWith("/api/admin/")) {
      if (!await canAccess(request)) { response.status(403).json({ error: "Agent 协作仅支持本机访问" }); return; }
      next(); return;
    }
    const user = await resolveUser(request);
    if (!user) { response.status(401).json({ error: "请先登录" }); return; }
    if (!user.isAdmin) { response.status(403).json({ error: "需要管理员权限" }); return; }
    next();
  });
  router.get("/agent-workspaces", async (_request, response) => {
    response.json({ workspaces: await database.selectFrom("agent_workspaces").selectAll().orderBy("createdAt").execute() });
  });
  router.get("/coding-agents", async (_request, response) => { response.json({ agents: await agentCatalog(options) }); });
  let picking = false;
  router.post("/agent-workspaces/select-folder", async (_request, response) => {
    if (picking) { response.status(409).json({ error: "请先完成当前目录选择" }); return; }
    if (!options.folderPicker && process.platform !== "darwin") { response.status(501).json({ error: "当前系统请手动填写项目目录" }); return; }
    picking = true;
    try {
      const command = options.folderPicker ?? { executable: "osascript", args: ["-e", 'POSIX path of (choose folder with prompt "选择 Agent 协作项目目录")'] };
      const result = await promisify(execFile)(command.executable, command.args ?? [], { timeout: 120_000, maxBuffer: 65536 });
      const path = await realpath(result.stdout.trim());
      if (!(await stat(path)).isDirectory()) throw new Error("所选路径不是目录");
      response.json({ path });
    } catch (error) {
      if (String((error as { stderr?: string }).stderr).includes("-128")) response.json({ path: null });
      else response.status(400).json({ error: "目录选择未完成，请重试或手动填写路径" });
    } finally { picking = false; }
  });
  router.post("/agent-workspaces", async (request, response) => {
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const input = request.body?.path;
    if (!name || name.length > 120 || typeof input !== "string" || !isAbsolute(input)) {
      response.status(400).json({ error: "请填写名称和本机绝对目录路径" }); return;
    }
    let path;
    try { path = await realpath(input); if (!(await stat(path)).isDirectory()) throw new Error(); }
    catch { response.status(400).json({ error: "工作区目录不存在或不可访问" }); return; }
    if (await database.selectFrom("agent_workspaces").select("id").where("path", "=", path).executeTakeFirst()) {
      response.status(409).json({ error: "工作区已经登记" }); return;
    }
    const workspace = { id: randomUUID(), name, path, createdAt: new Date().toISOString() };
    await database.insertInto("agent_workspaces").values(workspace).execute();
    response.status(201).json({ workspace });
  });
  const discussions = registerDiscussions(router, database, options, canAccess);
  router.delete("/agent-workspaces/:id", async (request, response) => {
    const workspaceId = request.params.id;
    const exists = await database.selectFrom("agent_workspaces").select("id").where("id", "=", workspaceId).executeTakeFirst();
    if (!exists) { response.status(404).json({ error: "工作区不存在" }); return; }
    const rows = await database.selectFrom("agent_discussions").select("id").where("workspaceId", "=", workspaceId).execute();
    for (const row of rows) await discussions.remove(row.id);
    await database.deleteFrom("agent_workspaces").where("id", "=", workspaceId).execute();
    response.json({ deleted: true, id: workspaceId, deletedDiscussions: rows.length });
  });
  app.use("/api", router);
  app.use("/api/admin", router);
  return () => discussions.close();
}
