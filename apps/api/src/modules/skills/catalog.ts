import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { discoverGitHubSkills } from "./discovery.js";

export async function sourceDetails(database: Kysely<DatabaseSchema>, id: string) {
  const source = await database.selectFrom("skill_sources").selectAll().where("id", "=", id).executeTakeFirst();
  if (!source) return undefined;
  const entries = await database.selectFrom("skill_entries").innerJoin("resources", "resources.id", "skill_entries.id")
    .selectAll("skill_entries").select(["resources.name", "resources.description", "resources.visibility"])
    .where("sourceId", "=", id).orderBy("repoRelativeDir").execute();
  return { source: { ...source, warnings: JSON.parse(source.warnings) as string[] }, skills: entries.map((entry) => ({ ...entry, published: Boolean(entry.published), missing: Boolean(entry.missing) })) };
}

export async function saveSkillSnapshot(database: Kysely<DatabaseSchema>, sourceId: string, result: Awaited<ReturnType<typeof discoverGitHubSkills>>) {
  const { commitSha, skills, warnings, ref, subpath, excluded, directories } = result;
  await database.transaction().execute(async (transaction) => {
    const previous = await transaction.selectFrom("skill_entries").selectAll().where("sourceId", "=", sourceId).execute();
    const present = new Set(skills.map((skill) => skill.repoRelativeDir));
    for (const entry of previous) if (!present.has(entry.repoRelativeDir)) {
      await transaction.updateTable("skill_entries").set({ missing: 1,
        missingReason: excluded[entry.repoRelativeDir] ?? (directories.includes(entry.repoRelativeDir) ? "not_discovered" : "directory_missing") })
        .where("id", "=", entry.id).execute();
    }
    for (const skill of skills) {
      const existing = await transaction.selectFrom("skill_entries").select("id").where("sourceId", "=", sourceId)
        .where("repoRelativeDir", "=", skill.repoRelativeDir).executeTakeFirst();
      const id = existing?.id ?? randomUUID();
      if (existing) {
        await transaction.updateTable("resources").set({ name: skill.name, description: skill.description }).where("id", "=", id).execute();
        await transaction.updateTable("skill_entries").set({ missing: 0, missingReason: null }).where("id", "=", id).execute();
      }
      else {
        await transaction.insertInto("resources").values({ id, type: "skill", visibility: "public", parentId: null, name: skill.name, description: skill.description }).execute();
        await transaction.insertInto("skill_entries").values({ id, sourceId, repoRelativeDir: skill.repoRelativeDir, published: 0, missing: 0 }).execute();
      }
    }
    await transaction.updateTable("skill_sources").set({ status: "ready", commitSha, parsedAt: new Date().toISOString(), warnings: JSON.stringify(warnings), error: null, errorCode: null, ref, subpath }).where("id", "=", sourceId).execute();
  });
}
