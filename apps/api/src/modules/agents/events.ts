import type { Router } from "express";
import type { ResolveSessionUser } from "../auth/session.js";
import type { Discussions } from "./discussions.js";

export function registerDiscussionEvents(router: Router, discussions: Discussions, resolveUser: ResolveSessionUser) {
  router.get("/agent-discussions/:id/events", async (request, response) => {
    const id = request.params.id;
    if (!await discussions.details(id)) { response.status(404).json({ error: "话题不存在" }); return; }
    response.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
    response.flushHeaders();
    let timer: NodeJS.Timeout | undefined;
    let busy = false, dirty = false, closed = false;
    const flush = async () => {
      timer = undefined;
      if (busy || closed) return;
      busy = true; dirty = false;
      try {
        const actor = await resolveUser(request);
        if (!actor?.isAdmin) { response.end(); return; }
        const detail = await discussions.details(id);
        if (!closed && !response.writableEnded && !response.destroyed && detail) {
          const writable = response.write(`id: ${detail.messages.at(-1)?.sequence ?? 0}\nevent: snapshot\ndata: ${JSON.stringify(detail)}\n\n`);
          if (!writable) await new Promise<void>((resolve) => {
            const finish = () => { response.off("drain", finish); response.off("close", finish); resolve(); };
            response.once("drain", finish); response.once("close", finish);
          });
        }
      } catch { response.end(); }
      finally { busy = false; if (dirty && !closed && !timer) timer = setTimeout(() => void flush(), 50); }
    };
    const changed = (changedId: string) => {
      if (changedId !== id || closed) return;
      dirty = true;
      if (!busy && !timer) timer = setTimeout(() => void flush(), 50);
    };
    const shutdown = () => response.end();
    discussions.on("change", changed); discussions.on("shutdown", shutdown);
    const heartbeat = setInterval(() => { dirty = true; if (!busy && !timer) void flush(); }, 15_000);
    response.once("close", () => {
      closed = true; clearInterval(heartbeat); if (timer) clearTimeout(timer);
      discussions.off("change", changed); discussions.off("shutdown", shutdown);
    });
    await flush();
  });
}
