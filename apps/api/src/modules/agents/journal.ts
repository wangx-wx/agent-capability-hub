import { EventEmitter } from "node:events";
import type { TranscriptEntry } from "./transcript-records.js";

export interface JournalEvent {
  sequence: number;
  discussionId: string;
  runId: string | null;
  type: string;
  data: Record<string, any>;
  createdAt: string;
}

const MAX_EVENTS_PER_DISCUSSION = 500;
const MAX_LIVE_ENTRIES_PER_AGENT = 300;

export class AgentJournal extends EventEmitter {
  private sequence = 0;
  private buffers = new Map<string, JournalEvent[]>();
  private live = new Map<string, TranscriptEntry[]>();

  push(discussionId: string, type: string, data: Record<string, any>, runId: string | null = null) {
    const createdAt = new Date().toISOString();
    const list = this.buffers.get(discussionId) ?? [];
    const prev = list.at(-1);
    if ((type === "text" || type === "thinking") && prev && prev.type === type && prev.runId === runId && typeof data.text === "string") {
      prev.data = { ...prev.data, text: `${prev.data.text ?? ""}${data.text}` };
      prev.createdAt = createdAt;
      prev.sequence = ++this.sequence;
      this.emit("event", prev);
      return;
    }
    const event: JournalEvent = { sequence: ++this.sequence, discussionId, runId, type, data, createdAt };
    list.push(event);
    if (list.length > MAX_EVENTS_PER_DISCUSSION) list.splice(0, list.length - MAX_EVENTS_PER_DISCUSSION);
    this.buffers.set(discussionId, list);
    this.emit("event", event);
  }

  async write(discussionId: string, type: string, data: Record<string, any>, runId: string | null = null) {
    this.push(discussionId, type, data, runId);
  }

  async flush() { /* In-memory journal flushes synchronously. */ }

  cursor(discussionId: string): number {
    return this.buffers.get(discussionId)?.at(-1)?.sequence ?? 0;
  }

  eventsAfter(discussionId: string, cursor: number): JournalEvent[] {
    const list = this.buffers.get(discussionId) ?? [];
    return list.filter(event => event.sequence > cursor).slice(0, 100);
  }

  recordLive(discussionId: string, kind: string, entry: TranscriptEntry) {
    const key = `${discussionId}:${kind}`;
    const list = this.live.get(key) ?? [];
    const prev = list.at(-1);
    if ((entry.type === "message" || entry.type === "thinking") && prev && prev.type === entry.type && prev.sessionId === entry.sessionId) {
      prev.text += entry.text;
      prev.timestamp = entry.timestamp ?? prev.timestamp;
      return;
    }
    list.push({ ...entry });
    if (list.length > MAX_LIVE_ENTRIES_PER_AGENT) list.splice(0, list.length - MAX_LIVE_ENTRIES_PER_AGENT);
    this.live.set(key, list);
  }

  liveEntries(discussionId: string, kind: string): TranscriptEntry[] {
    return (this.live.get(`${discussionId}:${kind}`) ?? []).map(entry => ({ ...entry }));
  }

  clearDiscussion(discussionId: string) {
    this.buffers.delete(discussionId);
    for (const key of this.live.keys()) {
      if (key.startsWith(`${discussionId}:`)) this.live.delete(key);
    }
  }
}
