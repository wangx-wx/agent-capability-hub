import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Kysely, Selectable } from "kysely";
import type { AgentDiscussionTable, DatabaseSchema } from "../../database/schema.js";
import { startAgent, type AgentKind, type AgentOptions, type AgentSession } from "./session.js";

export interface DiscussionOptions extends AgentOptions { discussionTimeoutMs?: number; contextBytes?: number }
const tasks = ["", "proposal", "review", "revision", "summary"];
type Job = { controller: AbortController; done: Promise<void>; sessions: Map<string, AgentSession>; fresh: Set<string>; wake: () => void };

export class Discussions extends EventEmitter {
  private jobs = new Map<string, Job>();
  private live = new Map<string, string>();
  private closed = false;
  constructor(private database: Kysely<DatabaseSchema>, private options: DiscussionOptions = {}) { super(); }

  async details(id: string) {
    const discussion = await this.database.selectFrom("agent_discussions").selectAll().where("id", "=", id).executeTakeFirst();
    if (!discussion) return undefined;
    const members = await this.database.selectFrom("agent_members").selectAll().where("discussionId", "=", id).orderBy("position").execute();
    const messages = await this.database.selectFrom("agent_messages").selectAll().where("discussionId", "=", id).orderBy("sequence").execute();
    return { discussion, members: members.map((member) => ({ ...member, text: this.live.get(member.id) ?? "" })),
      messages: messages.map((message) => ({ ...message, replyTo: JSON.parse(message.replyTo) as string[] })) };
  }

  async start(id: string) {
    if (this.closed) throw new Error("应用正在关闭");
    const detail = await this.details(id);
    if (this.closed) throw new Error("应用正在关闭");
    const active = this.jobs.get(id);
    if (!detail) throw new Error("话题不存在");
    if (active && detail.discussion.status === "paused") { await this.setStatus(id, "running"); active.wake(); return; }
    if (active || !["draft", "failed", "interrupted"].includes(detail.discussion.status)) throw new Error("话题当前不能启动");
    const controller = new AbortController();
    let finish!: () => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });
    const job: Job = { controller, done, sessions: new Map(), fresh: new Set(), wake: () => undefined };
    this.jobs.set(id, job);
    try {
      await this.setStatus(id, "running", null);
      void this.run(detail.discussion, job).then(finish, finish);
    } catch (error) { this.jobs.delete(id); finish(); throw error; }
  }

  async pause(id: string) {
    const detail = await this.details(id);
    if (!this.jobs.has(id) || detail?.discussion.status !== "running") throw new Error("话题当前不能暂停");
    await this.setStatus(id, "paused");
  }
  async cancel(id: string) {
    const detail = await this.details(id);
    if (!detail || ["completed", "cancelled"].includes(detail.discussion.status)) throw new Error("话题当前不能取消");
    await this.setStatus(id, "cancelled");
    const job = this.jobs.get(id);
    job?.controller.abort(); job?.wake();
    await job?.done;
  }
  async addInput(id: string, text: string) {
    await this.database.transaction().execute(async (transaction) => {
      const discussion = await transaction.selectFrom("agent_discussions").selectAll().where("id", "=", id).executeTakeFirst();
      if (!discussion || ["completed", "cancelled"].includes(discussion.status)) throw new Error("话题已结束");
      await transaction.insertInto("agent_messages").values({ id: randomUUID(), discussionId: id, stage: discussion.stage, sender: "user", text,
        replyTo: "[]", createdAt: new Date().toISOString() }).execute();
    });
    this.emit("change", id);
  }
  private async setStatus(id: string, status: string, error?: string | null) {
    await this.database.updateTable("agent_discussions").set({ status, updatedAt: new Date().toISOString(), ...(error !== undefined ? { error } : {}) }).where("id", "=", id).execute();
    this.emit("change", id);
  }
  private async run(discussion: Selectable<AgentDiscussionTable>, job: Job) {
    const { id } = discussion;
    const deadline = setTimeout(() => { job.controller.abort(new Error("讨论超过时间预算")); job.wake(); }, this.options.discussionTimeoutMs ?? 600_000);
    try {
      const workspace = await this.database.selectFrom("agent_workspaces").selectAll().where("id", "=", discussion.workspaceId).executeTakeFirstOrThrow();
      const members = await this.database.selectFrom("agent_members").selectAll().where("discussionId", "=", id).orderBy("position").execute();
      for (const member of members) {
        job.controller.signal.throwIfAborted();
        await this.database.updateTable("agent_members").set({ status: "starting", error: null, lastSequence: 0 }).where("id", "=", member.id).execute();
        this.emit("change", id);
        const session = await startAgent(member.kind as AgentKind, workspace.path, { ...this.options, signal: job.controller.signal }).catch(async (error) => {
          if (!job.controller.signal.aborted) await this.database.updateTable("agent_members").set({ status: "failed", error: error instanceof Error ? error.message : "启动失败" }).where("id", "=", member.id).execute();
          throw new Error(`${member.kind}: ${error instanceof Error ? error.message : "启动失败"}`);
        });
        job.sessions.set(member.id, session);
        job.fresh.add(member.id);
        await this.database.updateTable("agent_members").set({ sessionId: session.id, status: "ready" }).where("id", "=", member.id).execute();
        this.emit("change", id);
      }
      for (let stage = Math.max(1, discussion.stage); stage <= 4; stage++) {
        while ((await this.details(id))?.discussion.status === "paused" && !job.controller.signal.aborted) {
          await new Promise<void>((resolve) => { job.wake = resolve; });
        }
        job.controller.signal.throwIfAborted();
        await this.database.updateTable("agent_discussions").set({ stage }).where("id", "=", id).execute();
        this.emit("change", id);
        const snapshot = (await this.details(id))!;
        const selected = stage === 4 ? snapshot.members.slice(0, 1) : snapshot.members;
        // A fixed snapshot keeps parallel replies from changing another participant's input mid-stage.
        const results = await Promise.allSettled(selected.map(async (member) => {
          const saved = snapshot.messages.some((message) => message.stage === stage && message.sender === member.kind);
          const latestInput = snapshot.messages.filter((message) => message.sender === "user").at(-1);
          const inputRead = !latestInput || snapshot.messages.some((message) => message.sender === member.kind && message.replyTo.includes(latestInput.id));
          if (saved && (stage !== 4 || inputRead)) return;
          const messages = snapshot.messages.filter((message) => message.sequence > member.lastSequence && (message.sender !== member.kind || job.fresh.has(member.id)));
          const prompt = JSON.stringify({ task: tasks[stage], instruction: "请使用中文讨论，仅阅读项目。回应 messages 中的具体意见，说明依据和未决分歧。summary 阶段输出设计文档，并用 Markdown 标题列出共识、分歧与待决定事项、风险、实施计划；保留未决事项，不代替用户决定。",
            goal: discussion.goal, background: discussion.background, role: member.role, messages });
          if (Buffer.byteLength(prompt) > (this.options.contextBytes ?? 65536)) throw new Error("共享上下文超过预算，请缩小讨论范围");
          await this.database.updateTable("agent_members").set({ status: "running" }).where("id", "=", member.id).execute();
          this.live.set(member.id, ""); this.emit("change", id);
          const text = await job.sessions.get(member.id)!.run(prompt, (delta) => {
            this.live.set(member.id, (this.live.get(member.id) ?? "") + delta); this.emit("change", id);
          }).catch(async (error) => {
            if (!job.controller.signal.aborted) await this.database.updateTable("agent_members").set({ status: "failed", error: error instanceof Error ? error.message : "回合失败" }).where("id", "=", member.id).execute();
            throw new Error(`${member.kind}: ${error instanceof Error ? error.message : "回合失败"}`);
          });
          job.controller.signal.throwIfAborted();
          if (!text.trim()) throw new Error("Agent 没有返回正式发言");
          await this.database.insertInto("agent_messages").values({ id: randomUUID(), discussionId: id, stage, sender: member.kind, text,
            replyTo: JSON.stringify(messages.map((message) => message.id)), createdAt: new Date().toISOString() }).execute();
          await this.database.updateTable("agent_members").set({ status: "ready", lastSequence: snapshot.messages.at(-1)?.sequence ?? 0 }).where("id", "=", member.id).execute();
          this.live.delete(member.id); this.emit("change", id);
          job.fresh.delete(member.id);
        }));
        const failure = results.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") throw failure.reason;
        if (stage === 4) {
          job.controller.signal.throwIfAborted();
          const finished = await this.database.transaction().execute(async (transaction) => {
            const latestInput = await transaction.selectFrom("agent_messages").select("sequence").where("discussionId", "=", id).where("sender", "=", "user").orderBy("sequence", "desc").executeTakeFirst();
            if (latestInput && latestInput.sequence > (snapshot.messages.at(-1)?.sequence ?? 0)) return false;
            const summary = await transaction.selectFrom("agent_messages").select("text").where("discussionId", "=", id).where("stage", "=", 4).orderBy("sequence", "desc").executeTakeFirstOrThrow();
            await transaction.updateTable("agent_discussions").set({ status: "completed", result: summary.text, updatedAt: new Date().toISOString() }).where("id", "=", id).execute();
            return true;
          });
          if (finished) { this.emit("change", id); return; }
          stage--; // New input during summary gets a further bounded summary turn.
        }
      }
    } catch (error) {
      if ((await this.details(id))?.discussion.status !== "cancelled") {
        const reason = job.controller.signal.reason instanceof Error ? job.controller.signal.reason : error;
        await this.setStatus(id, "failed", reason instanceof Error ? reason.message : "讨论执行失败");
      }
    } finally {
      clearTimeout(deadline);
      await Promise.all([...job.sessions.values()].map((session) => session.close()));
      const members = await this.database.selectFrom("agent_members").select("id").where("discussionId", "=", id).execute();
      for (const member of members) this.live.delete(member.id);
      await this.database.updateTable("agent_members").set({ status: "stopped" }).where("discussionId", "=", id).where("status", "!=", "failed").execute();
      this.jobs.delete(id); this.emit("change", id);
    }
  }
  async close() {
    this.closed = true;
    for (const job of this.jobs.values()) { job.controller.abort(new Error("应用关闭，讨论已中断")); job.wake(); }
    await Promise.all([...this.jobs.values()].map((job) => job.done));
    this.emit("shutdown");
  }
}
