import type { Router } from "express";
import type { ResolveSessionUser } from "../auth/session.js";
import type { Discussions } from "./discussions.js";

export function registerDiscussionEvents(router: Router, discussions: Discussions, resolveUser: ResolveSessionUser) {
  router.get("/agent-discussions/:id/events", async (request, response) => {
    const id = request.params.id;
    if (!await discussions.details(id)) { response.status(404).json({ error: "话题不存在" }); return; }
    const lastId = request.get("Last-Event-ID");
    if (lastId !== undefined && !/^\d+$/.test(lastId)) { response.status(400).json({ error: "事件游标无效" }); return; }
    response.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
    response.flushHeaders();
    let cursor = Number(lastId ?? 0), closed = false, busy = true, dirty = false;
    let timer: NodeJS.Timeout | undefined;
    const send = async (event: string, data: unknown, sequence: number) => {
      if (closed) return;
      if (!response.write(`id: ${sequence}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) await new Promise<void>(resolve => {
        const finish = () => { response.off("drain", finish); response.off("close", finish); resolve(); };
        response.once("drain", finish); response.once("close", finish);
      });
    };
    const schedule = () => { if (!closed && !busy && !timer) timer = setTimeout(() => void flush(), 30); };
    const flush = async () => {
      timer = undefined; if (closed || busy) return;
      busy = true; dirty = false;
      try {
        const user = await resolveUser(request);
        if (!user?.isAdmin) { response.end(); return; }
        const events = await discussions.eventsAfter(id, cursor);
        for (const event of events) { await send("run-event", event, event.sequence); cursor = event.sequence; }
        if (events.length === 100) dirty = true;
      } catch { response.end(); }
      finally { busy = false; if (dirty) schedule(); }
    };
    const changed = (event: { discussionId: string }) => { if (event.discussionId === id) { dirty = true; schedule(); } };
    const shutdown = () => response.end();
    discussions.on("event", changed); discussions.on("shutdown", shutdown);
    const heartbeat = setInterval(() => {
      if (busy || closed) return;
      void resolveUser(request).then(user => { if (!user?.isAdmin) response.end(); else if (!closed) response.write(": heartbeat\n\n"); }).catch(() => response.end());
    }, 15_000);
    response.once("close", () => {
      closed = true; clearInterval(heartbeat); clearTimeout(timer);
      discussions.off("event", changed); discussions.off("shutdown", shutdown);
    });
    try {
      if (lastId === undefined) {
        const snapshot = await discussions.snapshot(id); cursor = snapshot.cursor;
        await send("snapshot", snapshot.detail, cursor);
      }
      busy = false; await flush();
    } catch { response.end(); }
  });
}
