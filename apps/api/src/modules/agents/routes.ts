import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { Router, type Express } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { ResolveSessionUser } from "../auth/session.js";
import { registerDiscussions } from "./discussion-routes.js";
import type { DiscussionOptions } from "./discussions.js";
import { agentCatalog } from "./catalog.js";

export function registerAgentRoutes(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveSessionUser, options: DiscussionOptions = {}) {
  const router = Router();
  router.use(["/agent-workspaces", "/coding-agents", "/agent-discussions"], async (request, response, next) => {
    const user = await resolveUser(request);
    if (!user) { response.status(401).json({ error: "请先登录" }); return; }
    if (!user.isAdmin) { response.status(403).json({ error: "需要管理员权限" }); return; }
    next();
  });
  router.get("/agent-workspaces", async (_request, response) => {
    response.json({ workspaces: await database.selectFrom("agent_workspaces").selectAll().orderBy("createdAt").execute() });
  });
  router.get("/coding-agents", async (_request, response) => { response.json({ agents: await agentCatalog(options) }); });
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
  const discussions = registerDiscussions(router, database, options, resolveUser);
  app.use("/api/admin", router);
  return () => discussions.close();
}
