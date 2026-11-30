import type { Router } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import { AGENT_KINDS, type AgentKind } from "./session.js";
import { TranscriptFiles, type SessionRoots } from "./transcript-files.js";
import type { TranscriptEntry } from "./transcript-records.js";
import type { Discussions } from "./discussions.js";

export function registerTranscripts(router: Router, database: Kysely<DatabaseSchema>, roots?: SessionRoots, discussions?: Discussions) {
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
    const runOrder = new Map<string, number>();
    const sessions = [];
    for (const sessionId of new Set(runs.map(run => run.sessionId).filter((value): value is string => !!value))) {
      const native = await files.read(kind as AgentKind, sessionId);
      sessions.push({ id: sessionId, source: native ? "native" : "platform", path: native?.path, generation: native?.generation ?? 0 });
      if (native) entries.push(...native.entries);
      const sessionRuns = runs.filter(value => value.sessionId === sessionId);
      for (const entry of native?.entries ?? []) runOrder.set(entry.id, sessionRuns[0].sequence);
      const isRunning = sessionRuns.some(run => run.status === "running");
      if (native && !isRunning) continue;
      for (const [runIndex, run] of sessionRuns.entries()) {
        const nativeEntries = native?.entries ?? [];
        let inputAt = -1;
        nativeEntries.forEach((entry, index) => { if (entry.type === "input" && run.prompt && entry.text.includes(run.prompt)) inputAt = index; });
        if (nativeEntries.length && run.status !== "running" && inputAt < 0) continue;
        const nextPrompt = sessionRuns[runIndex + 1]?.prompt;
        const end = nextPrompt ? nativeEntries.findIndex((entry, index) => index > inputAt && entry.type === "input" && entry.text.includes(nextPrompt)) : -1;
        const current = inputAt >= 0 ? nativeEntries.slice(inputAt, end >= 0 ? end : undefined) : [];
        for (const entry of current) runOrder.set(entry.id, run.sequence);
        const events = await database.selectFrom("agent_run_events").selectAll().where("runId", "=", run.id).orderBy("sequence").execute();
        const live: TranscriptEntry[] = [];
        if (run.prompt) live.push({ id: `platform:${run.id}:input`, sessionId, type: "input", text: run.prompt, timestamp: run.startedAt, source: "platform" });
        for (const event of events) {
          const data = JSON.parse(event.data);
          const type = event.type === "text" ? "message" : event.type as TranscriptEntry["type"];
          if (!["message", "thinking", "tool_call", "tool_result", "error"].includes(type)) {
            if (data.nativePrompt) live.push({ id: `platform:${event.sequence}`, sessionId, type: "input", text: data.nativePrompt, timestamp: event.createdAt, source: "platform" });
            continue;
          }
          const text = String(data.text ?? data.output ?? data.error ?? data.tool ?? "");
          const previous = live.at(-1);
          if (["message", "thinking"].includes(type) && previous?.type === type) previous.text += text;
          else live.push({ id: `platform:${event.sequence}`, sessionId, type, text, timestamp: event.createdAt, tool: data.tool, callId: data.callId, input: data.input, source: "platform" });
        }
        if (discussions) {
          for (const entry of discussions.liveEntries(id, kind)) {
            if (!live.some(item => item.id === entry.id)) live.push({ ...entry, sessionId });
          }
        }
        if (run.output && !live.some(entry => entry.type === "message")) live.push({ id: `platform:${run.id}:output`, sessionId, type: "message", text: run.output, source: "platform" });
        if (run.error) live.push({ id: `platform:${run.id}:error`, sessionId, type: "error", text: run.error, source: "platform" });
        const same = (item: TranscriptEntry, entry: TranscriptEntry) => item.type === entry.type &&
          (entry.callId ? item.callId === entry.callId : item.text === entry.text || item.text.startsWith(entry.text));
        for (const [index, entry] of live.entries()) {
          if (current.some(item => same(item, entry)) || (["message", "thinking"].includes(entry.type) && current.filter(item => item.type === entry.type).map(item => item.text).join("").includes(entry.text))) continue;
          runOrder.set(entry.id, run.sequence);
          const following = live.slice(index + 1).map(value => current.find(item => same(item, value))).find(Boolean);
          if (following) entries.splice(entries.indexOf(following), 0, entry); else entries.push(entry);
        }
      }
    }
    entries.sort((a, b) => (runOrder.get(a.id) ?? 0) - (runOrder.get(b.id) ?? 0));
    for (const entry of entries) {
      if (entry.text.length > 262144) { entry.text = entry.text.slice(0, 262144); entry.truncated = true; }
      const input = entry.input === undefined ? "" : JSON.stringify(entry.input);
      if (input.length > 262144) { entry.input = input.slice(0, 262144); entry.truncated = true; }
    }
    const at = before === undefined ? entries.length : entries.findIndex(entry => entry.id === before);
    const end = at < 0 ? entries.length : at;
    let start = Math.max(0, end - limit);
    while (start < end - 1 && Buffer.byteLength(JSON.stringify(entries.slice(start, end))) > 1_900_000) start++;
    response.json({ entries: entries.slice(start, end).map((entry, index) => ({ ...entry, order: start + index })), sessions,
      previousCursor: start > 0 ? entries[start].id : null, total: entries.length, generation: sessions.map(session => `${session.id}:${session.generation}`).join(",") });
  });
}
