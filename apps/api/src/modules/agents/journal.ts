import { EventEmitter } from "node:events";
import { sql, type Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";

type Entry = { discussionId: string; runId: string | null; type: string; data: string; createdAt: string };
export class AgentJournal extends EventEmitter {
  private pending: Entry[] = [];
  private timer?: NodeJS.Timeout;
  private chain = Promise.resolve();
  constructor(private database: Kysely<DatabaseSchema>) { super(); }
  push(discussionId: string, type: string, data: unknown, runId: string | null = null) {
    this.pending.push({ discussionId, runId, type, data: JSON.stringify(data), createdAt: new Date().toISOString() });
    this.timer ??= setTimeout(() => { void this.flush().catch(() => undefined); }, 150);
  }
  async write(discussionId: string, type: string, data: unknown, runId: string | null = null) {
    this.push(discussionId, type, data, runId); await this.flush();
  }
  async flush() {
    clearTimeout(this.timer); this.timer = undefined;
    const batch = this.pending.splice(0);
    if (batch.length) this.chain = this.chain.then(async () => {
      const rows = await this.database.transaction().execute(async transaction => {
        const texts = new Map<string, string>();
        for (const item of batch) if (item.type === "text" && item.runId) texts.set(item.runId, (texts.get(item.runId) ?? "") + JSON.parse(item.data).text);
        for (const [id, text] of texts) await transaction.updateTable("agent_runs").set({ partialText: sql`partialText || ${text}` }).where("id", "=", id).execute();
        return transaction.insertInto("agent_run_events").values(batch).returningAll().execute();
      });
      for (const row of rows) this.emit("event", { ...row, data: JSON.parse(row.data) });
    });
    await this.chain;
  }
}
