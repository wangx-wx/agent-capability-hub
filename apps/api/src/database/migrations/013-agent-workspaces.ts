import type { Kysely } from "kysely";

export const agentWorkspaceMigration = {
  async up(database: Kysely<any>) {
    await database.schema.createTable("agent_workspaces")
      .addColumn("id", "text", (column) => column.primaryKey())
      .addColumn("name", "text", (column) => column.notNull())
      .addColumn("path", "text", (column) => column.notNull().unique())
      .addColumn("createdAt", "text", (column) => column.notNull()).execute();
  },
};
