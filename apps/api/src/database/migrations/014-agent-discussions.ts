import type { Kysely } from "kysely";

export const agentDiscussionMigration = {
  async up(database: Kysely<any>) {
    await database.schema.createTable("agent_discussions")
      .addColumn("id", "text", (c) => c.primaryKey())
      .addColumn("workspaceId", "text", (c) => c.notNull().references("agent_workspaces.id"))
      .addColumn("title", "text", (c) => c.notNull()).addColumn("goal", "text", (c) => c.notNull())
      .addColumn("background", "text", (c) => c.notNull()).addColumn("status", "text", (c) => c.notNull())
      .addColumn("stage", "integer", (c) => c.notNull().defaultTo(0))
      .addColumn("result", "text").addColumn("error", "text")
      .addColumn("createdAt", "text", (c) => c.notNull()).addColumn("updatedAt", "text", (c) => c.notNull()).execute();
    await database.schema.createTable("agent_members")
      .addColumn("id", "text", (c) => c.primaryKey())
      .addColumn("discussionId", "text", (c) => c.notNull().references("agent_discussions.id"))
      .addColumn("kind", "text", (c) => c.notNull()).addColumn("role", "text", (c) => c.notNull())
      .addColumn("position", "integer", (c) => c.notNull()).addColumn("sessionId", "text")
      .addColumn("status", "text", (c) => c.notNull()).addColumn("error", "text")
      .addColumn("lastSequence", "integer", (c) => c.notNull().defaultTo(0)).execute();
    await database.schema.createTable("agent_messages")
      .addColumn("sequence", "integer", (c) => c.primaryKey().autoIncrement())
      .addColumn("id", "text", (c) => c.notNull().unique())
      .addColumn("discussionId", "text", (c) => c.notNull().references("agent_discussions.id"))
      .addColumn("stage", "integer", (c) => c.notNull()).addColumn("sender", "text", (c) => c.notNull())
      .addColumn("text", "text", (c) => c.notNull()).addColumn("replyTo", "text", (c) => c.notNull())
      .addColumn("createdAt", "text", (c) => c.notNull()).execute();
  },
};
