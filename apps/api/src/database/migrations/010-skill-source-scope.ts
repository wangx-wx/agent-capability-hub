import type { Migration } from "kysely";

export const skillSourceScopeMigration: Migration = {
  async up(database) {
    await database.schema.alterTable("skill_sources").addColumn("ref", "text").execute();
    await database.schema.alterTable("skill_sources").addColumn("subpath", "text").execute();
  },
  async down(database) {
    await database.schema.alterTable("skill_sources").dropColumn("subpath").execute();
    await database.schema.alterTable("skill_sources").dropColumn("ref").execute();
  },
};
