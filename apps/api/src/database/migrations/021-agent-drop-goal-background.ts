import type { Kysely } from "kysely";

export const agentDropGoalBackgroundMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_discussions").dropColumn("goal").execute();
    await database.schema.alterTable("agent_discussions").dropColumn("background").execute();
  },
};
