import { glob, open, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import type { AgentKind } from "./session.js";
import { transcriptRecord, type TranscriptEntry, type TranscriptNode } from "./transcript-records.js";

export type SessionRoots = Partial<Record<AgentKind, string>>;
type FileState = { inode: number; modified: number; offset: number; pending: Buffer; skipping: boolean; line: number;
  nodes: Map<string, TranscriptNode>; generation: number; leaf?: string };

export class TranscriptFiles {
  private files = new Map<string, FileState>();
  private paths = new Map<string, string>();
  private reading = new Map<string, Promise<{ entries: TranscriptEntry[]; path: string; generation: number } | null>>();
  private roots: Record<AgentKind, string>;
  constructor(roots: SessionRoots = {}) {
    this.roots = { codex: join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions"),
      claude: join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects"), pi: join(homedir(), ".pi/agent/sessions"),
      antigravity: join(homedir(), ".gemini/antigravity-cli/brain"), ...roots };
  }
  async read(kind: AgentKind, sessionId: string) {
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(sessionId)) return null;
    const key = `${kind}:${sessionId}`;
    const active = this.reading.get(key);
    if (active) return active;
    const work = this.load(kind, sessionId).catch(() => null);
    this.reading.set(key, work);
    try { return await work; } finally { this.reading.delete(key); }
  }
  private async load(kind: AgentKind, sessionId: string) {
    const root = resolve(this.roots[kind]);
    const key = `${kind}:${sessionId}`;
    let path = this.paths.get(key);
    if (!path) {
      if (kind === "antigravity") path = join(root, sessionId, ".system_generated/logs/transcript.jsonl");
      else for await (const match of glob(`**/*${sessionId}*.jsonl`, { cwd: root })) { path = join(root, match); break; }
      if (!path) return null;
      const canonical = await realpath(path);
      const within = relative(await realpath(root), canonical);
      if (within === ".." || within.startsWith(`..${sep}`)) return null;
      path = canonical; this.paths.set(key, path);
    }
    const info = await stat(path);
    let state = this.files.get(path);
    if (!state || state.inode !== info.ino || info.size < state.offset || (info.size === state.offset && info.mtimeMs !== state.modified)) {
      state = { inode: info.ino, modified: info.mtimeMs, offset: 0, pending: Buffer.alloc(0), skipping: false, line: 0,
        nodes: new Map(), generation: (state?.generation ?? 0) + 1 };
      this.files.set(path, state);
    }
    const file = await open(path, "r");
    try {
      while (state.offset < info.size) {
        const chunk = Buffer.alloc(Math.min(65536, info.size - state.offset));
        const { bytesRead } = await file.read(chunk, 0, chunk.length, state.offset);
        if (!bytesRead) break;
        state.offset += bytesRead;
        let remaining = chunk.subarray(0, bytesRead);
        let end;
        while ((end = remaining.indexOf(10)) !== -1) {
          const line = Buffer.concat([state.pending, remaining.subarray(0, end)]);
          state.pending = Buffer.alloc(0); state.line++;
          if (!state.skipping && line.length <= 2_097_152) {
            try {
              const record = JSON.parse(line.toString("utf8"));
              if (record && typeof record === "object") {
                const node = transcriptRecord(kind, sessionId, record, state.line);
                if (node.parent !== undefined) {
                  if (!state.nodes.has(node.key) && state.leaf && node.parent !== state.leaf) state.generation++;
                  state.leaf = node.key;
                }
                if (node.entries.length || node.parent !== undefined) state.nodes.set(node.key, node);
              }
            } catch { /* A malformed native record does not prevent reading later records. */ }
          } else {
            const key = `oversized:${state.line}`;
            state.nodes.set(key, { key, entries: [{ id: `${sessionId}:${key}`, sessionId, source: "native", type: "activity",
              text: "原生记录过长（超过 2 MiB），此条内容已跳过。", truncated: true }] });
          }
          state.skipping = false; remaining = remaining.subarray(end + 1);
        }
        state.pending = Buffer.concat([state.pending, remaining]);
        if (state.pending.length > 2_097_152) { state.pending = Buffer.alloc(0); state.skipping = true; }
      }
    } finally { await file.close(); }
    state.modified = info.mtimeMs;
    let nodes = [...state.nodes.values()];
    if (state.leaf) {
      const branch: TranscriptNode[] = [], seen = new Set<string>();
      let key: string | null | undefined = state.leaf;
      while (key && !seen.has(key)) {
        seen.add(key); const node = state.nodes.get(key); if (!node) break;
        branch.push(node); key = node.parent;
      }
      nodes = [...branch.reverse(), ...nodes.filter(node => node.key.startsWith("oversized:"))];
    }
    return { path, generation: state.generation, entries: nodes.flatMap(node => node.entries) };
  }
}
