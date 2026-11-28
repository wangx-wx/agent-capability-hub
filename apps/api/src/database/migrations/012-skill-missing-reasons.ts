import type { Migration } from "kysely";

export const skillMissingReasonMigration: Migration = {
  async up(database) { await database.schema.alterTable("skill_entries").addColumn("missingReason", "text").execute(); },
  async down(database) { await database.schema.alterTable("skill_entries").dropColumn("missingReason").execute(); },
};
