import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";
import { StringDecoder } from "node:string_decoder";

export interface AgentCommand { executable: string; args?: string[] }
export type RecordMessage = Record<string, any>;

const DEFAULT_MAX_LINE_BYTES = 16 * 1024 * 1024;

export class JsonProcess extends EventEmitter {
  readonly child: ChildProcessWithoutNullStreams;
  private sequence = 0;
  private buffer = "";
  private skippingLine = false;
  private decoder = new StringDecoder("utf8");
  private bytes = 0;
  private pending = new Map<string, { resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  private error?: Error;
  private stderr = "";
  private closed?: Promise<void>;

  constructor(
    command: AgentCommand,
    cwd: string,
    private timeoutMs: number,
    private maxBytes?: number,
    private acp = false,
    private maxLineBytes = DEFAULT_MAX_LINE_BYTES,
  ) {
    super();
    this.child = spawn(command.executable, command.args ?? [], { cwd, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    this.child.on("error", (error) => this.fail(error));
    this.child.stdin.on("error", (error) => this.fail(error));
    this.child.on("close", (code) => this.fail(new Error(`Agent 进程结束 (${code ?? "signal"})${this.stderrTail ? `：${this.stderrTail}` : ""}`)));
    this.child.stderr.on("data", (chunk: Buffer) => {
      this.appendDiagnostic(chunk.toString());
      this.emit("activity");
    });
    this.child.stdout.on("data", (chunk: Buffer) => {
      this.emit("activity");
      this.bytes += chunk.length;
      if (this.maxBytes !== undefined && this.bytes > this.maxBytes) {
        this.fail(new Error("Agent 协议输出超过预算"));
        void this.close();
        return;
      }
      this.buffer += this.decoder.write(chunk);
      let newline;
      while ((newline = this.buffer.indexOf("\n")) !== -1) {
        const line = this.buffer.slice(0, newline).trim();
        this.buffer = this.buffer.slice(newline + 1);
        if (this.skippingLine) {
          this.skippingLine = false;
          this.appendDiagnostic("[stdout] 跳过超过单行上限的协议记录\n");
          continue;
        }
        if (!line) continue;
        let record;
        try {
          record = JSON.parse(line);
          if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error();
        } catch {
          this.appendDiagnostic(`[stdout] ${line.slice(0, 500)}\n`);
          continue;
        }
        if (record.id !== undefined && !record.method && this.pending.has(String(record.id))) {
          const request = this.pending.get(String(record.id))!;
          clearTimeout(request.timer);
          this.pending.delete(String(record.id));
          if (record.error || record.success === false) request.reject(new Error(record.error?.message ?? String(record.error ?? "Agent 请求失败")));
          else request.resolve(record.result ?? record.data ?? record);
        }
        try { this.emit("record", record); }
        catch { this.fail(new Error("Agent 协议事件无效")); void this.close(); return; }
      }
      if (!this.skippingLine && Buffer.byteLength(this.buffer) > this.maxLineBytes) {
        this.buffer = "";
        this.skippingLine = true;
      }
    });
  }

  private appendDiagnostic(text: string) {
    this.stderr = (this.stderr + text).slice(-4000);
  }

  resetBudget() { this.bytes = 0; }
  get failure() { return this.error; }
  get stderrTail() { return this.stderr.trim(); }
  send(message: RecordMessage) {
    if (this.error) throw this.error;
    this.child.stdin.write(JSON.stringify(message) + "\n", (error) => { if (error) this.fail(error); });
  }
  request(method: string, params: RecordMessage = {}, rpc = true, timeoutMs = this.timeoutMs): Promise<any> {
    if (this.error) return Promise.reject(this.error);
    const id = String(++this.sequence);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error("Agent 请求超时")); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.send(rpc ? { ...(this.acp ? { jsonrpc: "2.0" } : {}), id, method, params } : { id, type: method, ...params }); }
      catch (error) { clearTimeout(timer); this.pending.delete(id); reject(error); }
    });
  }
  private fail(error: Error) {
    if (this.error) return;
    this.error = error;
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(error); }
    this.pending.clear();
    this.emit("failure", error);
  }
  close(): Promise<void> {
    if (this.closed) return this.closed;
    this.closed = new Promise((resolve) => {
      if (this.child.exitCode !== null || this.child.signalCode !== null || !this.child.pid) { resolve(); return; }
      const signal = (name: NodeJS.Signals) => {
        try { if (process.platform === "win32") this.child.kill(name); else process.kill(-this.child.pid!, name); } catch { /* Already exited. */ }
      };
      const terminate = setTimeout(() => signal("SIGTERM"), 250);
      const kill = setTimeout(() => signal("SIGKILL"), 1000);
      this.child.once("close", () => { clearTimeout(terminate); clearTimeout(kill); resolve(); });
      this.child.stdin.end();
    });
    return this.closed;
  }
}
