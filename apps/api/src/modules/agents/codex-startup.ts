import type { JsonProcess, RecordMessage } from "./process.js";

export class CodexStartup {
  private records: RecordMessage[] = [];
  private onRecord = (record: RecordMessage) => { this.records.push(record); this.changed(); };
  private changed: () => void = () => undefined;
  constructor(private process: JsonProcess) { process.on("record", this.onRecord); }
  async wait(id: string, resumed: boolean, timeoutMs: number) {
    try {
      await new Promise<void>((resolve, reject) => {
        let quiet: NodeJS.Timeout | undefined;
        const finish = (error?: Error) => {
          clearTimeout(deadline); clearTimeout(quiet); this.process.off("failure", failed);
          if (error) reject(error); else resolve();
        };
        const failed = (error: Error) => finish(error);
        const deadline = setTimeout(() => finish(new Error("Codex 线程启动未完成")), timeoutMs);
        this.changed = () => {
          clearTimeout(quiet);
          const seen = resumed || this.records.some(record => record.method === "thread/started" && record.params?.thread?.id === id);
          const servers = new Map<string, string>();
          for (const record of this.records) if (record.method === "mcpServer/startupStatus/updated" && record.params?.threadId === id) servers.set(record.params.name, record.params.status);
          if (seen && ![...servers.values()].some(status => ["starting", "pending"].includes(status))) quiet = setTimeout(() => finish(), 100);
        };
        this.process.on("failure", failed);
        if (this.process.failure) finish(this.process.failure); else this.changed();
      });
    } finally { this.dispose(); }
  }
  dispose() { this.changed = () => undefined; this.process.off("record", this.onRecord); }
}
