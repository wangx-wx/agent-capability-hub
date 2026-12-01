import type { Kysely } from "kysely";

export const agentPermissionModeMigration = {
  async up(database: Kysely<any>) {
    await database.schema
      .alterTable("agent_discussions")
      .addColumn("permissionMode", "text", col => col.notNull().defaultTo("full_auto"))
      .execute();
  },
};
