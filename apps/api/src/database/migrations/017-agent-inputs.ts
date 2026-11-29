import type { Kysely } from "kysely";
export const agentInputMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_runs").addColumn("changes", "text").execute();
    await database.schema.alterTable("agent_messages").addColumn("recipient", "text").execute();
    await database.schema.alterTable("agent_messages").addColumn("inputStatus", "text").execute();
  },
};
