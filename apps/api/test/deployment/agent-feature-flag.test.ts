import Sqlite from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { Kysely, SqliteDialect } from "kysely";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { isAgentCollaborationEnabled } from "../../src/config/features.js";
import { initializeDatabase } from "../../src/database/initialize.js";
import type { DatabaseSchema } from "../../src/database/schema.js";

describe("AGENT_COLLABORATION_ENABLED feature flag", () => {
  let database: Kysely<DatabaseSchema> | undefined;
  const originalEnv = process.env.AGENT_COLLABORATION_ENABLED;

  afterEach(async () => {
    if (originalEnv === undefined) {
      delete process.env.AGENT_COLLABORATION_ENABLED;
    } else {
      process.env.AGENT_COLLABORATION_ENABLED = originalEnv;
    }
    await database?.destroy();
    database = undefined;
  });

  it("parses boolean env values and rejects invalid values", () => {
    expect(isAgentCollaborationEnabled(undefined)).toBe(true);
    expect(isAgentCollaborationEnabled("")).toBe(true);
    expect(isAgentCollaborationEnabled("true")).toBe(true);
    expect(isAgentCollaborationEnabled("TRUE")).toBe(true);
    expect(isAgentCollaborationEnabled("1")).toBe(true);
    expect(isAgentCollaborationEnabled("false")).toBe(false);
    expect(isAgentCollaborationEnabled("FALSE")).toBe(false);
    expect(isAgentCollaborationEnabled("0")).toBe(false);
    expect(() => isAgentCollaborationEnabled("flase")).toThrow(/AGENT_COLLABORATION_ENABLED/);
  });

  it("exposes /api/features as enabled by default", async () => {
    delete process.env.AGENT_COLLABORATION_ENABLED;
    database = new Kysely<DatabaseSchema>({
      dialect: new SqliteDialect({ database: new Sqlite(":memory:") }),
    });
    await initializeDatabase(database, { adminUsername: "admin", adminPassword: "test-password-123" });

    const app = createApp(database);
    const features = await request(app).get("/api/features");
    expect(features.status).toBe(200);
    expect(features.body).toEqual({ agentCollaboration: true, mcpPublicOrigin: null });

    const workspaces = await request(app).get("/api/agent-workspaces");
    expect(workspaces.status).toBe(200);
    await app.locals.closeMcp();
  });

  it("skips agent routes and returns 404 when AGENT_COLLABORATION_ENABLED=false", async () => {
    process.env.AGENT_COLLABORATION_ENABLED = "false";
    database = new Kysely<DatabaseSchema>({
      dialect: new SqliteDialect({ database: new Sqlite(":memory:") }),
    });
    await initializeDatabase(database, { adminUsername: "admin", adminPassword: "test-password-123" });

    const app = createApp(database);

    const features = await request(app).get("/api/features");
    expect(features.status).toBe(200);
    expect(features.body).toEqual({ agentCollaboration: false, mcpPublicOrigin: null });

    for (const path of [
      "/api/agent-workspaces",
      "/api/coding-agents",
      "/api/agent-discussions",
      "/api/admin/agent-workspaces",
      "/api/admin/coding-agents",
      "/api/admin/agent-discussions",
    ]) {
      const response = await request(app).get(path);
      expect(response.status).toBe(404);
    }

    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);

    const skills = await request(app).get("/api/skills");
    expect(skills.status).toBe(200);
    await app.locals.closeMcp();
  });
});
