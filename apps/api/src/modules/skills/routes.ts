import { randomUUID } from "node:crypto";
import { Router, type Express } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { ResolveSessionUser } from "../auth/session.js";
import { configuredSourceScope, parseGitHubSource } from "./source.js";
import { discoverGitHubSkills } from "./discovery.js";
import { saveSkillSnapshot, sourceDetails } from "./catalog.js";
import type { SkillOptions } from "./github.js";
import { SkillDiscoveryError } from "./errors.js";
import { registerSkillPublication } from "./publication.js";

export function registerSkillRoutes(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveSessionUser, options: SkillOptions = {}) {
  registerSkillPublication(app, database, resolveUser);
  const active = new Map<string, { controller: AbortController; done: Promise<void> }>();
  const router = Router();
  router.use(async (request, response, next) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    if (!actor.isAdmin) { response.status(403).json({ error: "Administrator access required" }); return; }
    next();
  });
  router.post("/", async (request, response) => {
    let scope;
    try { scope = configuredSourceScope(parseGitHubSource(request.body?.url), request.body.ref, request.body.subpath); }
    catch (error) { response.status(400).json({ error: error instanceof Error ? error.message : "GitHub 来源地址格式无效" }); return; }
    const source = { id: randomUUID(), url: request.body.url as string, status: "pending", commitSha: null, parsedAt: null, ...scope };
    await database.insertInto("skill_sources").values(source).execute();
    response.status(201).json({ source });
  });
  router.get("/", async (_request, response) => {
    const sources = await database.selectFrom("skill_sources").selectAll().orderBy("url").execute();
    response.json({ sources });
  });
  router.get("/:id", async (request, response) => {
    const detail = await sourceDetails(database, request.params.id);
    if (!detail) { response.status(404).json({ error: "未找到 Skills 来源" }); return; }
    response.json(detail);
  });
  router.post("/:id/refresh", async (request, response) => {
    const detail = await sourceDetails(database, request.params.id);
    if (!detail) { response.status(404).json({ error: "未找到 Skills 来源" }); return; }
    if (active.has(detail.source.id)) { response.status(409).json({ error: "该来源正在刷新，请等待完成" }); return; }
    const controller = new AbortController();
    let finish!: () => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });
    active.set(detail.source.id, { controller, done });
    const onClose = () => { if (!response.writableEnded) controller.abort(new SkillDiscoveryError("刷新连接已断开，解析已取消", "cancelled")); };
    response.once("close", onClose);
    try {
      await database.updateTable("skill_sources").set({ lastAttemptAt: new Date().toISOString() }).where("id", "=", detail.source.id).execute();
      try {
        const result = await discoverGitHubSkills(detail.source.url, options, { ref: detail.source.ref, subpath: detail.source.subpath }, controller.signal);
        controller.signal.throwIfAborted();
        await saveSkillSnapshot(database, detail.source.id, result.commitSha, result.skills, result.warnings, { ref: result.ref, subpath: result.subpath });
      } catch (error) {
        await database.updateTable("skill_sources").set({ status: error instanceof SkillDiscoveryError ? error.state : "incomplete",
          error: error instanceof Error ? error.message : "来源读取失败", errorCode: error instanceof SkillDiscoveryError ? error.code : "network_error" })
          .where("id", "=", detail.source.id).execute();
      }
      if (!response.destroyed) response.json(await sourceDetails(database, detail.source.id));
    } finally { response.removeListener("close", onClose); active.delete(detail.source.id); finish(); }
  });
  app.use("/api/admin/skill-sources", router);
  return async () => {
    for (const job of active.values()) job.controller.abort(new SkillDiscoveryError("应用关闭，解析已取消", "cancelled"));
    await Promise.all([...active.values()].map((job) => job.done));
  };
}
