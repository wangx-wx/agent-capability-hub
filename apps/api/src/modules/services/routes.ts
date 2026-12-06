import { randomUUID } from "node:crypto";
import { Router, type Express, type Request } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import type { ServiceTable } from "../../database/schema.js";
import type { McpSources } from "../mcp/sources.js";
import { registerSyncRoutes } from "../mcp/sync.js";
import { registerToolTestRoutes } from "../tools/test.js";
import { registerServiceEditRoutes } from "./edit.js";
import { registerRestToolRoutes } from "../rest/tools.js";
import { registerToolEditRoutes } from "../tools/edit.js";
import { canViewService, listVisibleTools, presentTool, visibleResourceIds } from "../tools/catalog.js";
import { executeTool } from "../tools/execution.js";

type ResolveUser = (request: Request) => Promise<{ id: string; isAdmin: boolean } | null>;

export function serviceQuery(database: Kysely<DatabaseSchema>) {
  return database.selectFrom("services").innerJoin("resources", "resources.id", "services.id")
    .selectAll("services").select(["resources.name", "resources.description"]);
}

export function presentService(
  service: ServiceTable & { name: string; description: string },
  connectionStatus = "disconnected",
  toolCount = 0,
) {
  return { ...service, enabled: Boolean(service.enabled), headers: JSON.parse(service.headers), connectionStatus, toolCount };
}

export function parseService(body: Record<string, unknown>): ServiceTable & { name: string; description: string } {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw new Error("Service name is required");
  const namespace = body.namespace ?? (name.toLowerCase().replace(/[^a-z0-9_.-]+/g, "-").replace(/^-+|-+$/g, "") || "service");
  if (typeof namespace !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(namespace)) throw new Error("Invalid service namespace");
  if (body.kind !== "mcp" && body.kind !== "rest") throw new Error("Unsupported service kind");
  const url = new URL(typeof body.url === "string" ? body.url : "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Expected an HTTP(S) URL without embedded credentials");
  const headers = body.headers ?? {};
  if (!headers || typeof headers !== "object" || Array.isArray(headers) || !Object.values(headers).every((value) => typeof value === "string")) {
    throw new Error("Headers must contain string values");
  }
  new Headers(headers as Record<string, string>);
  const transport = body.transport ?? "http";
  if (transport !== "http" && transport !== "sse") throw new Error("Unsupported MCP transport");
  const timeoutSeconds = body.timeoutSeconds ?? 60;
  if (typeof timeoutSeconds !== "number" || !Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0) throw new Error("Timeout must be positive");
  if (body.enabled !== undefined && typeof body.enabled !== "boolean") throw new Error("Enabled must be a boolean");
  return {
    id: randomUUID(), name, description: typeof body.description === "string" ? body.description : "",
    kind: body.kind, namespace, url: url.toString(), transport,
    headers: JSON.stringify(headers), timeoutSeconds, enabled: body.enabled === true ? 1 : 0,
  } satisfies ServiceTable & { name: string; description: string };
}

export function registerServiceRoutes(app: Express, database: Kysely<DatabaseSchema>, resolveUser: ResolveUser, sources: McpSources) {
  app.get("/api/services/catalog", async (request, response) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    const services = await serviceQuery(database).where("services.kind", "=", "mcp").orderBy("resources.name").execute();
    const authorized = actor.isAdmin ? services : await Promise.all(services.map(async (service) =>
      await canViewService(database, service.id, { userId: actor.id, isAdmin: false }) ? service : undefined));
    const allowed = authorized.filter((service): service is NonNullable<typeof service> => Boolean(service));
    const allTools = await listVisibleTools(database, sources, { userId: actor.id, isAdmin: actor.isAdmin });
    const counts = new Map<string, number>();
    for (const tool of allTools) counts.set(tool.serviceId, (counts.get(tool.serviceId) ?? 0) + 1);
    response.json({ services: allowed.map((service) => ({
      ...presentService(service, sources.status(service), counts.get(service.id) ?? 0),
      url: `/${service.namespace}/mcp`, headers: {},
    })) });
  });
  app.get("/api/services/:id/tools", async (request, response) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    const service = await serviceQuery(database).where("services.id", "=", request.params.id).where("services.kind", "=", "mcp").executeTakeFirst();
    if (!service || !await canViewService(database, service.id, { userId: actor.id, isAdmin: actor.isAdmin })) {
      response.status(404).json({ error: "MCP service not found" }); return;
    }
    const tools = await listVisibleTools(database, sources, { userId: actor.id, isAdmin: actor.isAdmin }, service.id);
    response.json({ tools: tools.map(presentTool) });
  });
  app.post("/api/services/:id/tools/:toolId/test", async (request, response) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    const caller = { userId: actor.id, isAdmin: actor.isAdmin };
    const service = await serviceQuery(database).where("services.id", "=", request.params.id).where("services.kind", "=", "mcp").executeTakeFirst();
    if (!service || !service.enabled || !await canViewService(database, service.id, caller)) {
      response.status(404).json({ error: "MCP service not found" }); return;
    }
    const visible = await listVisibleTools(database, sources, caller, service.id);
    const tool = visible.find((row) => row.id === request.params.toolId);
    if (!tool) { response.status(404).json({ error: "Tool not found" }); return; }
    const args = request.body?.arguments ?? {};
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      response.status(400).json({ error: "Arguments must be an object" }); return;
    }
    response.json({ result: await executeTool(database, sources, tool.id, args, caller) });
  });

  const router = Router();
  router.use(async (request, response, next) => {
    const actor = await resolveUser(request);
    if (!actor) { response.status(401).json({ error: "Authentication required" }); return; }
    if (!actor.isAdmin) { response.status(403).json({ error: "Administrator access required" }); return; }
    response.locals.actorId = actor.id;
    next();
  });
  const forgetSync = registerSyncRoutes(router, database, sources);
  registerToolTestRoutes(router, database, sources);
  registerServiceEditRoutes(router, database, sources, forgetSync);
  registerRestToolRoutes(router, database, sources.limits);
  registerToolEditRoutes(router, database, sources.limits);
  router.post("/:id/test-connection", async (request, response) => {
    const service = await serviceQuery(database).where("services.id", "=", request.params.id).executeTakeFirst();
    if (!service) { response.status(404).json({ error: "Service not found" }); return; }
    if (service.kind === "rest") { response.json({ connectionStatus: "ready" }); return; }
    try {
      const serverInfo = await sources.withClient(service, async (client) => client.getServerVersion());
      response.json({ connectionStatus: sources.status(service), serverInfo });
    } catch (error) { response.json({ connectionStatus: sources.status(service), error: error instanceof Error ? error.message : "Connection failed" }); }
  });
  router.get("/", async (_request, response) => {
    const [services, counts] = await Promise.all([
      serviceQuery(database).orderBy("resources.name").execute(),
      database.selectFrom("tools").select(["serviceId", (eb) => eb.fn.countAll<number>().as("count")]).groupBy("serviceId").execute(),
    ]);
    const toolCounts = new Map(counts.map((row) => [row.serviceId, Number(row.count)]));
    response.json({
      services: services.map((service) => presentService(service, sources.status(service), toolCounts.get(service.id) ?? 0)),
    });
  });
  router.get("/:id", async (request, response) => {
    const [service, toolCountRow] = await Promise.all([
      serviceQuery(database).where("services.id", "=", request.params.id).executeTakeFirst(),
      database.selectFrom("tools").select((eb) => eb.fn.countAll<number>().as("count")).where("serviceId", "=", request.params.id).executeTakeFirst(),
    ]);
    if (!service) { response.status(404).json({ error: "Service not found" }); return; }
    response.json({ service: presentService(service, sources.status(service), Number(toolCountRow?.count ?? 0)) });
  });
  router.post("/", async (request, response) => {
    let service: ReturnType<typeof parseService>;
    try { service = parseService(request.body ?? {}); }
    catch (error) { response.status(400).json({ error: error instanceof Error ? error.message : "Invalid service" }); return; }
    if (await database.selectFrom("services").select("id").where("namespace", "=", service.namespace).executeTakeFirst()) {
      response.status(409).json({ error: "Namespace already exists" }); return;
    }
    const { name, description, ...row } = service;
    await database.transaction().execute(async (transaction) => {
      await transaction.insertInto("resources").values({
        id: service.id, type: "service", visibility: "restricted", parentId: null, name, description,
      }).execute();
      await transaction.insertInto("services").values(row).execute();
    });
    sources.watch(row);
    response.status(201).json({ service: presentService(service) });
  });
  app.use("/api/admin/services", router);
}
