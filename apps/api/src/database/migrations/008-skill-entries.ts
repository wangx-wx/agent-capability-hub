import type { Migration } from "kysely";

export const skillEntryMigration: Migration = {
  async up(database) {
    await database.schema.createTable("skill_entries")
      .addColumn("id", "text", (column) => column.primaryKey().references("resources.id"))
      .addColumn("sourceId", "text", (column) => column.notNull().references("skill_sources.id"))
      .addColumn("repoRelativeDir", "text", (column) => column.notNull())
      .addColumn("published", "integer", (column) => column.notNull().defaultTo(0))
      .addColumn("missing", "integer", (column) => column.notNull().defaultTo(0))
      .addUniqueConstraint("skill_source_directory", ["sourceId", "repoRelativeDir"])
      .execute();
  },
  async down(database) { await database.schema.dropTable("skill_entries").execute(); },
};
