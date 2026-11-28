import { randomUUID } from "node:crypto";
import { Router, type Express } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { ResolveSessionUser } from "../auth/session.js";
import { parseGitHubSource } from "./source.js";

export function registerSkillRoutes(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveSessionUser) {
  const router = Router();
  router.use(async (request, response, next) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    if (!actor.isAdmin) { response.status(403).json({ error: "Administrator access required" }); return; }
    next();
  });
  router.post("/", async (request, response) => {
    try { parseGitHubSource(request.body?.url); }
    catch (error) { response.status(400).json({ error: error instanceof Error ? error.message : "GitHub 来源地址格式无效" }); return; }
    const source = { id: randomUUID(), url: request.body.url as string, status: "pending", commitSha: null, parsedAt: null };
    await database.insertInto("skill_sources").values(source).execute();
    response.status(201).json({ source });
  });
  router.get("/", async (_request, response) => {
    const sources = await database.selectFrom("skill_sources").selectAll().orderBy("url").execute();
    response.json({ sources });
  });
  app.use("/api/admin/skill-sources", router);
}
