import type { Kysely } from "kysely";

export const agentNativeCollabMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_discussions").addColumn("collaborationMode", "text", col => col.notNull().defaultTo("leader")).execute();
    await database.schema.alterTable("agent_discussions").addColumn("relayCount", "integer", col => col.notNull().defaultTo(0)).execute();
    await database.schema.alterTable("agent_members").addColumn("prompt", "text", col => col.notNull().defaultTo("")).execute();
  },
};
