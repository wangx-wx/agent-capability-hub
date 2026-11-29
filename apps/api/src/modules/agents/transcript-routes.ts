import type { Router } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import { AGENT_KINDS, type AgentKind } from "./session.js";
import { TranscriptFiles, type SessionRoots } from "./transcript-files.js";
import type { TranscriptEntry } from "./transcript-records.js";

export function registerTranscripts(router: Router, database: Kysely<DatabaseSchema>, roots?: SessionRoots) {
  const files = new TranscriptFiles(roots);
  router.get("/agent-discussions/:id/agents/:kind/transcript", async (request, response) => {
    const { id, kind } = request.params;
    if (!AGENT_KINDS.includes(kind as AgentKind) || !await database.selectFrom("agent_members").select("id").where("discussionId", "=", id).where("kind", "=", kind).executeTakeFirst()) {
      response.status(404).json({ error: "任务成员不存在" }); return;
    }
    const limit = Number(request.query.limit ?? 100);
    const before = request.query.before;
    if (!Number.isInteger(limit) || limit < 1 || limit > 200 || (before !== undefined && (typeof before !== "string" || before.length > 200))) {
      response.status(400).json({ error: "记录分页参数无效" }); return;
    }
    const runs = await database.selectFrom("agent_runs").selectAll().where("discussionId", "=", id).where("kind", "=", kind).orderBy("sequence").execute();
    const entries: TranscriptEntry[] = [];
    const sessions = [];
    for (const sessionId of new Set(runs.map(run => run.sessionId).filter((value): value is string => !!value))) {
      const native = await files.read(kind as AgentKind, sessionId);
      sessions.push({ id: sessionId, source: native ? "native" : "platform", path: native?.path, generation: native?.generation ?? 0 });
      if (native) entries.push(...native.entries);
    }
    const at = before === undefined ? entries.length : entries.findIndex(entry => entry.id === before);
    const end = at < 0 ? entries.length : at;
    const start = Math.max(0, end - limit);
    response.json({ entries: entries.slice(start, end).map((entry, index) => ({ ...entry, order: start + index })), sessions,
      previousCursor: start > 0 ? entries[start].id : null, total: entries.length, generation: sessions.map(session => `${session.id}:${session.generation}`).join(",") });
  });
}
