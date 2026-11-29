import type { Kysely } from "kysely";
export const agentEventMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_runs").addColumn("partialText", "text", c => c.notNull().defaultTo("")).execute();
    await database.schema.createTable("agent_run_events")
      .addColumn("sequence", "integer", c => c.primaryKey().autoIncrement()).addColumn("discussionId", "text", c => c.notNull())
      .addColumn("runId", "text").addColumn("type", "text", c => c.notNull()).addColumn("data", "text", c => c.notNull())
      .addColumn("createdAt", "text", c => c.notNull()).execute();
    await database.schema.createIndex("agent_events_discussion_sequence").on("agent_run_events").columns(["discussionId", "sequence"]).execute();
    await database.schema.createIndex("agent_events_run_sequence").on("agent_run_events").columns(["runId", "sequence"]).execute();
  },
};
