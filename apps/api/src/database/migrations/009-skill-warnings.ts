import type { Migration } from "kysely";

export const skillWarningMigration: Migration = {
  async up(database) { await database.schema.alterTable("skill_sources").addColumn("warnings", "text", (column) => column.notNull().defaultTo("[]")).execute(); },
  async down(database) { await database.schema.alterTable("skill_sources").dropColumn("warnings").execute(); },
};
