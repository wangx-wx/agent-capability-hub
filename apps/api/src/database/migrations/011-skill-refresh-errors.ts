import type { Migration } from "kysely";

export const skillRefreshErrorMigration: Migration = {
  async up(database) {
    for (const column of ["error", "errorCode", "lastAttemptAt"]) await database.schema.alterTable("skill_sources").addColumn(column, "text").execute();
  },
  async down(database) {
    for (const column of ["lastAttemptAt", "errorCode", "error"]) await database.schema.alterTable("skill_sources").dropColumn(column).execute();
  },
};
