import { sql, type Kysely } from "kysely";

export const agentTeamMigration = {
  async up(database: Kysely<any>) {
    await database.schema.alterTable("agent_discussions").addColumn("hostKind", "text", c => c.notNull().defaultTo("codex")).execute();
    await database.schema.alterTable("agent_discussions").addColumn("mode", "text", c => c.notNull().defaultTo("readonly")).execute();
    await sql`update agent_discussions set hostKind = coalesce((select kind from agent_members where discussionId = agent_discussions.id order by position limit 1), 'codex')`.execute(database);
    await database.schema.createTable("agent_assignments")
      .addColumn("id", "text", c => c.primaryKey()).addColumn("discussionId", "text", c => c.notNull())
      .addColumn("round", "integer", c => c.notNull()).addColumn("agent", "text", c => c.notNull())
      .addColumn("task", "text", c => c.notNull()).addColumn("plan", "text", c => c.notNull())
      .addColumn("mode", "text", c => c.notNull()).addColumn("status", "text", c => c.notNull())
      .addColumn("createdAt", "text", c => c.notNull()).execute();
    await database.schema.createTable("agent_runs")
      .addColumn("sequence", "integer", c => c.primaryKey().autoIncrement()).addColumn("id", "text", c => c.notNull().unique())
      .addColumn("discussionId", "text", c => c.notNull()).addColumn("assignmentId", "text")
      .addColumn("kind", "text", c => c.notNull()).addColumn("role", "text", c => c.notNull())
      .addColumn("mode", "text", c => c.notNull()).addColumn("status", "text", c => c.notNull())
      .addColumn("prompt", "text", c => c.notNull()).addColumn("output", "text").addColumn("action", "text")
      .addColumn("sessionId", "text").addColumn("error", "text")
      .addColumn("startedAt", "text", c => c.notNull()).addColumn("completedAt", "text").execute();
  },
};
