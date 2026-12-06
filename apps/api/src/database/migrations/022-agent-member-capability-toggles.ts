import type { Kysely } from "kysely";

export const agentMemberCapabilityTogglesMigration = {
  async up(database: Kysely<any>) {
    await database.schema
      .alterTable("agent_members")
      .addColumn("enableMcp", "integer", col => col.notNull().defaultTo(1))
      .execute();
    await database.schema
      .alterTable("agent_members")
      .addColumn("enableSkills", "integer", col => col.notNull().defaultTo(1))
      .execute();
  },
};
