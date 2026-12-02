import express from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "./database/schema.js";
import { registerApiKeyRoutes } from "./modules/api-keys/routes.js";
import { registerResourceRoutes } from "./modules/resources/routes.js";
import { registerMcpRoutes, type McpOptions } from "./modules/mcp/gateway.js";
import { registerServiceRoutes } from "./modules/services/routes.js";
import { McpSources } from "./modules/mcp/sources.js";
import { registerAuditRoutes } from "./modules/audit/routes.js";
import { gatewayLimits } from "./config/limits.js";
import { registerImportRoutes } from "./modules/imports/routes.js";
import { getSessionUser } from "./modules/auth/session.js";
import { registerAuthRoutes } from "./modules/auth/routes.js";
import { registerRoleRoutes } from "./modules/roles/routes.js";
import { registerUserRoutes } from "./modules/users/routes.js";
import { registerSkillRoutes } from "./modules/skills/routes.js";
import type { SkillOptions } from "./modules/skills/github.js";
import { registerAgentRoutes } from "./modules/agents/routes.js";
import type { DiscussionOptions } from "./modules/agents/discussions.js";

export function createApp(database: Kysely<DatabaseSchema>, options: McpOptions & { skills?: SkillOptions; agents?: DiscussionOptions } = {}) {
  const app = express();
  const limits = gatewayLimits(options.limits);
  app.use("/mcp", express.json({ limit: limits.requestBytes }));
  app.use(express.json({ limit: Math.max(limits.requestBytes, limits.importBytes * 6) + 65536 }));

  const resolveUser = (request: express.Request) => getSessionUser(database, request);
  registerAuthRoutes(app, database, resolveUser);
  registerRoleRoutes(app, database, resolveUser);
  registerUserRoutes(app, database, resolveUser);
  const closeAgents = registerAgentRoutes(app, database, resolveUser, options.agents);

  app.get("/api/health", async (_request, response) => {
    try {
      await database.selectNoFrom((expression) => expression.lit(1).as("value")).executeTakeFirst();
      response.json({ status: "ok", database: "ok" });
    } catch {
      response.status(503).json({ status: "error", database: "unavailable" });
    }
  });

  registerResourceRoutes(app, database, resolveUser);
  const closeSkills = registerSkillRoutes(app, database, resolveUser, options.skills);
  registerApiKeyRoutes(app, database, resolveUser);
  registerAuditRoutes(app, database, resolveUser);
  registerImportRoutes(app, database, resolveUser, limits);
  const sources = new McpSources(limits);
  registerServiceRoutes(app, database, resolveUser, sources);
  const closeMcp = registerMcpRoutes(app, database, sources, options);
  app.locals.closeMcp = async () => { await closeAgents(); await closeSkills(); await closeMcp(); await sources.close(); };
  app.locals.startMcp = async () => {
    for (const service of await database.selectFrom("services").where("enabled", "=", 1).selectAll().execute()) sources.watch(service);
  };
  app.use((error: { status?: number; code?: string }, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const status = ["SQLITE_CONSTRAINT_UNIQUE", "23505"].includes(error.code ?? "") ? 409 : error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
    response.status(status).json({ error: status === 409 ? "Public tool name or namespace already exists" : status === 413 ? "Request exceeds the configured byte limit" : status === 400 ? "Invalid request body" : "Request could not be completed" });
  });

  return app;
}
