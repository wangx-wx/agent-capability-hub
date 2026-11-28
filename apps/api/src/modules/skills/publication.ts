import type { Express } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { AuthenticatedUser, ResolveSessionUser } from "../auth/session.js";
import { sourceDetails } from "./catalog.js";
import { visibleResourceIds } from "../tools/catalog.js";
import { skillInstallCommand } from "./command.js";
import { SKILL_AGENTS } from "./agents.js";

export function publishedSkillQuery(database: Kysely<DatabaseSchema>) {
  return database.selectFrom("skill_entries")
    .innerJoin("resources", "resources.id", "skill_entries.id")
    .innerJoin("skill_sources", "skill_sources.id", "skill_entries.sourceId")
    .selectAll("skill_entries").select(["resources.name", "resources.description", "resources.visibility", "skill_sources.url as sourceUrl",
      "skill_sources.ref", "skill_sources.commitSha", "skill_sources.parsedAt", "skill_sources.status as refreshStatus"])
    .where("published", "=", 1).where("missing", "=", 0).orderBy("resources.name");
}

export async function visibleSkills(database: Kysely<DatabaseSchema>, actor: AuthenticatedUser | null) {
  const skills = await publishedSkillQuery(database).execute();
  const grants = actor ? await visibleResourceIds(database, { userId: actor.id, isAdmin: actor.isAdmin }) : new Set<string>();
  return skills.filter((skill) => skill.visibility === "public" || grants === null || grants.has(skill.id));
}

export function registerSkillPublication(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveSessionUser) {
  app.get("/api/skills", async (request, response) => {
    const skills = await visibleSkills(database, await resolveUser(request));
    response.json({ skills, agents: SKILL_AGENTS });
  });
  app.get("/api/skills/:id/command", async (request, response) => {
    const skills = await visibleSkills(database, await resolveUser(request));
    const skill = skills.find((entry) => entry.id === request.params.id);
    if (!skill) { response.status(404).json({ error: "未找到可见的 Skill" }); return; }
    try { response.json({ command: skillInstallCommand(skill, request.query.agent) }); }
    catch (error) { response.status(400).json({ error: error instanceof Error ? error.message : "安装命令无法生成" }); }
  });
  app.patch("/api/admin/skills/:id", async (request, response) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    if (!actor.isAdmin) { response.status(403).json({ error: "Administrator access required" }); return; }
    const { published, visibility } = request.body ?? {};
    if ((published === undefined && visibility === undefined) || (published !== undefined && typeof published !== "boolean") ||
      (visibility !== undefined && visibility !== "public" && visibility !== "restricted")) {
      response.status(400).json({ error: "请提供有效的发布状态或可见性" }); return;
    }
    const entry = await database.selectFrom("skill_entries").selectAll().where("id", "=", request.params.id).executeTakeFirst();
    if (!entry) { response.status(404).json({ error: "未找到 Skill" }); return; }
    if (published && entry.missing) { response.status(400).json({ error: "Skill 已从来源消失，请先成功刷新来源" }); return; }
    await database.transaction().execute(async (transaction) => {
      if (published !== undefined) await transaction.updateTable("skill_entries").set({ published: published ? 1 : 0 }).where("id", "=", entry.id).execute();
      if (visibility !== undefined) await transaction.updateTable("resources").set({ visibility }).where("id", "=", entry.id).execute();
    });
    const detail = (await sourceDetails(database, entry.sourceId))!;
    response.json({ skill: detail.skills.find((skill) => skill.id === entry.id) });
  });
}
