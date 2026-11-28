import type { Migration } from "kysely";

export const skillSourceMigration: Migration = {
  async up(database) {
    await database.schema.createTable("skill_sources")
      .addColumn("id", "text", (column) => column.primaryKey())
      .addColumn("url", "text", (column) => column.notNull())
      .addColumn("status", "text", (column) => column.notNull())
      .addColumn("commitSha", "text")
      .addColumn("parsedAt", "text")
      .execute();
  },
  async down(database) { await database.schema.dropTable("skill_sources").execute(); },
};
