import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Kysely, Selectable } from "kysely";
import type { AgentDiscussionTable, DatabaseSchema } from "../../database/schema.js";
import {
  startAgent,
  type AgentKind,
  type AgentOptions,
  type AgentSession,
  type ApprovalOption,
  type ApprovalRequest,
  type ApprovalResponse,
  type PermissionMode,
} from "./session.js";
import { normalizeApprovalResponse } from "./adapters.js";
import { AgentJournal } from "./journal.js";
import { buildAgentPrompt, parseMentions } from "./mentions.js";
import { buildTeamPrompt } from "./team-prompt.js";
import type { AgentCommand } from "./process.js";
import type { SessionRoots } from "./transcript-files.js";

export interface DiscussionOptions extends AgentOptions {
  discussionTimeoutMs?: number;
  contextBytes?: number;
  maxRelaySteps?: number;
  folderPicker?: AgentCommand;
  sessionRoots?: SessionRoots;
}

export interface PublicApproval {
  id: string;
  discussionId: string;
  runId: string;
  kind: AgentKind;
  tool?: string;
  command?: string;
  path?: string;
  detail?: unknown;
  options?: ApprovalOption[];
  createdAt: string;
}

type PendingApproval = PublicApproval & { resolve: (response: ApprovalResponse) => void };
type QueueItem = { kind: string; triggerMessageId?: string };
type Job = { controller: AbortController; done: Promise<void>; sessions: Map<string, AgentSession>; wake: () => void; finishing: boolean };

const now = () => new Date().toISOString();
const isPendingUserInput = (msg: { sender: string; inputStatus: string | null }) =>
  msg.sender === "user" && msg.inputStatus !== "responded" && msg.inputStatus !== "failed";

export class Discussions extends EventEmitter {
  private jobs = new Map<string, Job>();
  private approvals = new Map<string, PendingApproval>();
  private trustedTools = new Map<string, Set<string>>();
  private closed = false;
  private journal = new AgentJournal();

  constructor(private database: Kysely<DatabaseSchema>, private options: DiscussionOptions = {}) {
    super();
    this.journal.on("event", value => this.emit("event", value));
  }

  private publicApprovals(discussionId: string): PublicApproval[] {
    return [...this.approvals.values()]
      .filter(item => item.discussionId === discussionId)
      .map(({ resolve: _resolve, ...pub }) => pub);
  }

  private denyAllApprovals(discussionId: string) {
    for (const [id, item] of this.approvals.entries()) {
      if (item.discussionId !== discussionId) continue;
      this.approvals.delete(id);
      item.resolve("deny");
    }
  }

  async details(id: string, database = this.database) {
    const discussion = await database.selectFrom("agent_discussions").selectAll().where("id", "=", id).executeTakeFirst();
    if (!discussion) return undefined;
    const members = await database.selectFrom("agent_members").selectAll().where("discussionId", "=", id).orderBy("position").execute();
    const messages = await database.selectFrom("agent_messages").selectAll().where("discussionId", "=", id).orderBy("sequence").execute();
    const runs = await database.selectFrom("agent_runs")
      .select(["id", "sequence", "assignmentId", "kind", "role", "mode", "status", "sessionId", "error", "startedAt", "completedAt", "partialText"])
      .where("discussionId", "=", id).orderBy("sequence").execute();
    const memberKinds = members.map(member => member.kind);
    return {
      discussion,
      members: members.map(member => ({
        ...member,
        enableMcp: Boolean(member.enableMcp),
        enableSkills: Boolean(member.enableSkills),
        text: "",
      })),
      messages: messages.map(message => ({
        ...message,
        replyTo: JSON.parse(message.replyTo) as string[],
        mentions: parseMentions(message.text, memberKinds, message.sender === "user" ? undefined : message.sender),
      })),
      assignments: [],
      runs,
      approvals: this.publicApprovals(id),
    };
  }

  async snapshot(id: string) {
    return { detail: await this.details(id), cursor: this.journal.cursor(id) };
  }

  async eventsAfter(id: string, cursor: number) {
    return this.journal.eventsAfter(id, cursor);
  }

  liveEntries(id: string, kind: string) {
    return this.journal.liveEntries(id, kind);
  }

  async start(id: string) {
    if (this.closed) throw new Error("应用正在关闭");
    const detail = await this.details(id);
    if (this.closed) throw new Error("应用正在关闭");
    if (!detail) throw new Error("话题不存在");
    const active = this.jobs.get(id);
    if (active && ["paused", "waiting_user", "waiting_continue"].includes(detail.discussion.status)) {
      if (detail.discussion.status === "waiting_continue") {
        await this.database.updateTable("agent_discussions").set({ relayCount: 0, updatedAt: now() }).where("id", "=", id).execute();
      }
      await this.setStatus(id, "running", null);
      active.wake();
      return;
    }
    if (active || detail.discussion.status === "cancelled") throw new Error("话题当前不能启动");
    await this.database.updateTable("agent_discussions").set({ relayCount: 0, updatedAt: now() }).where("id", "=", id).execute();
    const controller = new AbortController();
    let finish!: () => void;
    const done = new Promise<void>(resolve => { finish = resolve; });
    const job: Job = { controller, done, sessions: new Map(), wake: () => undefined, finishing: false };
    this.jobs.set(id, job);
    try {
      await this.setStatus(id, "running", null);
      void this.run(detail.discussion, job).then(finish, finish);
    } catch (error) {
      this.jobs.delete(id);
      finish();
      throw error;
    }
  }

  async continueRelay(id: string) {
    const detail = await this.details(id);
    if (!detail) throw new Error("话题不存在");
    if (!["waiting_continue", "paused"].includes(detail.discussion.status)) throw new Error("话题当前无需继续");
    await this.start(id);
  }

  async pause(id: string) {
    const detail = await this.details(id);
    if (!this.jobs.has(id) || detail?.discussion.status !== "running") throw new Error("话题当前不能暂停");
    await this.setStatus(id, "paused");
  }

  async cancel(id: string) {
    const detail = await this.details(id);
    if (!detail || ["cancelled"].includes(detail.discussion.status)) throw new Error("话题当前不能取消");
    await this.setStatus(id, "cancelled");
    this.denyAllApprovals(id);
    const job = this.jobs.get(id);
    job?.controller.abort();
    job?.wake();
    await job?.done;
  }

  async remove(id: string): Promise<boolean> {
    const exists = await this.database.selectFrom("agent_discussions").select("id").where("id", "=", id).executeTakeFirst();
    if (!exists) return false;
    this.denyAllApprovals(id);
    const job = this.jobs.get(id);
    if (job) {
      await this.database.updateTable("agent_discussions").set({ status: "cancelled", updatedAt: now() }).where("id", "=", id).execute();
      job.controller.abort();
      job.wake();
      await job.done;
    }
    this.trustedTools.delete(id);
    this.journal.clearDiscussion(id);
    await this.database.transaction().execute(async (tx) => {
      await tx.deleteFrom("agent_run_events").where("discussionId", "=", id).execute();
      await tx.deleteFrom("agent_runs").where("discussionId", "=", id).execute();
      await tx.deleteFrom("agent_assignments").where("discussionId", "=", id).execute();
      await tx.deleteFrom("agent_messages").where("discussionId", "=", id).execute();
      await tx.deleteFrom("agent_members").where("discussionId", "=", id).execute();
      await tx.deleteFrom("agent_discussions").where("id", "=", id).execute();
    });
    this.emit("change", id);
    return true;
  }

  async resolveApproval(discussionId: string, approvalId: string, response: ApprovalResponse) {
    const pending = this.approvals.get(approvalId);
    if (!pending || pending.discussionId !== discussionId) throw new Error("审批请求不存在或已处理");
    this.approvals.delete(approvalId);
    const { decision, optionId } = normalizeApprovalResponse(response);
    if (decision === "allow_session") {
      const set = this.trustedTools.get(discussionId) ?? new Set<string>();
      set.add(`${pending.kind}:${pending.tool ?? "*"}`);
      this.trustedTools.set(discussionId, set);
    }
    await this.database.updateTable("agent_members").set({ status: "running" })
      .where("discussionId", "=", discussionId).where("kind", "=", pending.kind).execute();
    await this.journal.write(discussionId, "approval_resolved", { id: approvalId, kind: pending.kind, decision, optionId }, pending.runId);
    this.emit("change", discussionId);
    pending.resolve({ decision, optionId });
  }

  async addInput(id: string, text: string, recipient?: string) {
    const detail = await this.details(id);
    if (!detail) throw new Error("话题不存在");
    if (detail.discussion.status === "cancelled") throw new Error("话题已结束");
    const memberKinds = detail.members.map(member => member.kind);
    const mentioned = parseMentions(text, memberKinds);
    const target = recipient ?? mentioned[0] ?? detail.discussion.hostKind;
    if (!memberKinds.includes(target)) throw new Error("接收者不属于本任务");

    const message = await this.database.insertInto("agent_messages").values({
      id: randomUUID(),
      discussionId: id,
      stage: detail.discussion.stage,
      sender: "user",
      recipient: target,
      inputStatus: "queued",
      text,
      replyTo: "[]",
      createdAt: now(),
    }).returningAll().executeTakeFirstOrThrow();

    await this.database.updateTable("agent_discussions").set({ relayCount: 0, updatedAt: now() }).where("id", "=", id).execute();
    await this.journal.write(id, "message", { message: { ...message, replyTo: [], mentions: mentioned } });
    this.emit("change", id);

    const active = this.jobs.get(id);
    const running = await this.database.selectFrom("agent_runs").selectAll()
      .where("discussionId", "=", id).where("kind", "=", target).where("status", "=", "running")
      .orderBy("sequence", "desc").executeTakeFirst();
    const session = running && active?.sessions.get(target);
    if (running && session && await session.supplement(text)) {
      await this.database.updateTable("agent_messages").set({ inputStatus: "delivered", deliveryRunId: running.id }).where("id", "=", message.id).execute();
      await this.journal.write(id, "input_status", { ids: [message.id], status: "delivered" }, running.id);
      return;
    }

    if (active && active.finishing) {
      await active.done;
      if (detail.discussion.status !== "paused") await this.start(id);
    } else if (active) {
      if (["waiting_user", "waiting_continue"].includes(detail.discussion.status)) {
        await this.setStatus(id, "running", null);
        active.wake();
      }
    } else if (detail.discussion.status !== "paused") {
      await this.start(id);
    }
  }

  private async setStatus(id: string, status: string, error?: string | null) {
    await this.database.updateTable("agent_discussions").set({ status, updatedAt: now(), ...(error !== undefined ? { error } : {}) }).where("id", "=", id).execute();
    this.emit("change", id);
    await this.journal.write(id, "task_status", { status, ...(error !== undefined ? { error } : {}) });
  }

  private async markInputs(discussionId: string, ids: string[], status: "responded" | "failed", runId?: string) {
    if (!ids.length) return;
    await this.database.updateTable("agent_messages").set({ inputStatus: status }).where("id", "in", ids).execute();
    await this.journal.write(discussionId, "input_status", { ids, status }, runId);
  }

  private async waitWhilePaused(id: string, job: Job) {
    while (true) {
      job.controller.signal.throwIfAborted();
      const status = (await this.database.selectFrom("agent_discussions").select("status").where("id", "=", id).executeTakeFirst())?.status;
      if (status !== "paused" && status !== "waiting_continue") return;
      await new Promise<void>(resolve => { job.wake = resolve; });
    }
  }

  private async invoke(discussion: Selectable<AgentDiscussionTable>, job: Job, kind: string, triggerMessageId?: string) {
    await this.waitWhilePaused(discussion.id, job);
    const detail = (await this.details(discussion.id))!;
    const member = detail.members.find(value => value.kind === kind)!;
    const workspace = await this.database.selectFrom("agent_workspaces").selectAll().where("id", "=", discussion.workspaceId).executeTakeFirstOrThrow();

    const unreadUsers = detail.messages.filter(msg => isPendingUserInput(msg) && msg.recipient === kind);
    const runId = randomUUID();
    let session = job.sessions.get(kind);
    let resumedInThisCall = false;

    const onApproval = async (req: ApprovalRequest): Promise<ApprovalResponse> => {
      const trustKey = `${req.kind}:${req.tool ?? "*"}`;
      if (this.trustedTools.get(discussion.id)?.has(trustKey)) {
        return "allow_session";
      }
      const approvalId = randomUUID();
      await this.database.updateTable("agent_members").set({ status: "waiting_approval" }).where("id", "=", member.id).execute();
      const pub: PublicApproval = {
        id: approvalId,
        discussionId: discussion.id,
        runId,
        kind: req.kind,
        tool: req.tool,
        command: req.command,
        path: req.path,
        detail: req.detail,
        options: req.options,
        createdAt: now(),
      };
      return new Promise<ApprovalResponse>((resolve) => {
        this.approvals.set(approvalId, { ...pub, resolve });
        void this.journal.write(discussion.id, "approval_required", { approval: pub }, runId);
        this.emit("change", discussion.id);
      });
    };

    if (!session) {
      await this.database.updateTable("agent_members").set({ status: "starting", error: null }).where("id", "=", member.id).execute();
      await this.journal.write(discussion.id, "member_status", { id: member.id, status: "starting", error: null });
      const previousSessionId = member.sessionId ?? (await this.database.selectFrom("agent_runs").select("sessionId")
        .where("discussionId", "=", discussion.id).where("kind", "=", kind).where("sessionId", "is not", null)
        .orderBy("sequence", "desc").executeTakeFirst())?.sessionId ?? undefined;
      const permissionMode: PermissionMode = detail.discussion.permissionMode === "workspace_approval" ? "workspace_approval" : "full_auto";
      const teamPrompt = buildTeamPrompt({
        kind: kind as AgentKind,
        workspacePath: workspace.path,
        title: detail.discussion.title,
        members: detail.members.map(item => ({ kind: item.kind, role: item.role, prompt: item.prompt })),
      });
      try {
        session = await startAgent(kind as AgentKind, workspace.path, {
          ...this.options,
          permissionMode,
          enableMcp: member.enableMcp,
          enableSkills: member.enableSkills,
          systemPrompt: teamPrompt.prompt,
          resumeSessionId: previousSessionId,
          signal: job.controller.signal,
          onApproval,
        });
        resumedInThisCall = session.resumed;
      } catch (error) {
        if (!job.controller.signal.aborted) {
          const message = error instanceof Error ? error.message : "启动失败";
          await this.database.updateTable("agent_members").set({ status: "failed", error: message }).where("id", "=", member.id).execute();
          await this.journal.write(discussion.id, "member_status", { id: member.id, status: "failed", error: message });
          await this.markInputs(discussion.id, unreadUsers.map(item => item.id), "failed");
        }
        throw error;
      }
      job.sessions.set(kind, session);
    } else {
      resumedInThisCall = true;
    }

    const trigger = triggerMessageId
      ? detail.messages.find(msg => msg.id === triggerMessageId)
      : unreadUsers.at(-1);
    const lastSeq = member.lastSequence ?? 0;
    const isIncremental = resumedInThisCall;
    const groupMessages = isIncremental
      ? detail.messages.filter(msg => msg.sequence > lastSeq && msg.sender !== kind)
      : detail.messages;
    const fedMaxSequence = groupMessages.length ? groupMessages[groupMessages.length - 1].sequence : lastSeq;

    const prompt = buildAgentPrompt({
      workspacePath: workspace.path,
      title: detail.discussion.title,
      kind,
      isHost: kind === detail.discussion.hostKind,
      collaborationMode: detail.discussion.collaborationMode || "leader",
      memberPrompt: member.prompt ?? "",
      members: detail.members.map(item => ({ kind: item.kind, role: item.role, prompt: item.prompt })),
      resumed: resumedInThisCall,
      isIncremental,
      groupMessages: groupMessages.map(item => ({ sender: item.sender, text: item.text, recipient: item.recipient })),
    });

    await this.database.insertInto("agent_runs").values({
      id: runId,
      discussionId: discussion.id,
      assignmentId: null,
      kind,
      role: kind === detail.discussion.hostKind ? "host" : "worker",
      mode: "workspace_write",
      status: "running",
      prompt: "",
      output: null,
      action: null,
      sessionId: session.id,
      error: null,
      startedAt: now(),
      completedAt: null,
    }).execute();
    await this.database.updateTable("agent_members").set({ status: "running", sessionId: session.id, error: null }).where("id", "=", member.id).execute();
    this.journal.recordLive(discussion.id, kind, { id: `live:${runId}:input`, sessionId: session.id, type: "input", text: prompt, timestamp: now(), source: "platform" });
    await this.journal.write(discussion.id, "run_started", { run: { id: runId, kind, status: "running", sessionId: session.id, startedAt: now() }, memberId: member.id }, runId);
    this.emit("change", discussion.id);

    try {
      const output = await session.run(prompt, undefined, event => {
        this.journal.push(discussion.id, event.type, event, runId);
        const type = event.type === "text" ? "message" : event.type;
        if (["message", "thinking", "tool_call", "tool_result", "error"].includes(type)) {
          this.journal.recordLive(discussion.id, kind, {
            id: `live:${runId}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
            sessionId: session!.id,
            type: type as any,
            text: String(event.text ?? event.output ?? event.tool ?? ""),
            tool: event.tool,
            callId: event.callId,
            input: event.input,
            timestamp: now(),
            source: "platform",
          });
        }
      });

      job.controller.signal.throwIfAborted();
      await this.markInputs(discussion.id, unreadUsers.map(item => item.id), "responded", runId);

      const trimmed = output.trim() || "（无文本输出）";
      await this.database.updateTable("agent_runs").set({ status: "completed", output: trimmed, sessionId: session.id, completedAt: now() }).where("id", "=", runId).execute();
      const savedMessage = await this.database.insertInto("agent_messages").values({
        id: randomUUID(),
        discussionId: discussion.id,
        stage: detail.discussion.stage,
        sender: kind,
        text: trimmed,
        replyTo: JSON.stringify(trigger ? [trigger.id] : []),
        createdAt: now(),
      }).returningAll().executeTakeFirstOrThrow();

      await this.database.updateTable("agent_members")
        .set({ status: "ready", error: null, sessionId: session.id, lastSequence: Math.max(lastSeq, fedMaxSequence) })
        .where("id", "=", member.id).execute();
      const mentions = parseMentions(trimmed, detail.members.map(item => item.kind), kind);
      await this.journal.write(discussion.id, "message", { message: { ...savedMessage, replyTo: trigger ? [trigger.id] : [], mentions } }, runId);
      await this.journal.write(discussion.id, "run_completed", { status: "completed", memberId: member.id }, runId);
      return { message: savedMessage, mentions };
    } catch (error) {
      const errText = error instanceof Error ? error.message : "运行失败";
      await this.database.updateTable("agent_runs").set({ status: "failed", error: errText, completedAt: now() }).where("id", "=", runId).execute();
      await this.database.updateTable("agent_members").set({ status: "failed", error: errText }).where("id", "=", member.id).execute();
      if (!job.controller.signal.aborted) {
        const delivered = await this.database.selectFrom("agent_messages").select("id")
          .where("discussionId", "=", discussion.id).where("deliveryRunId", "=", runId).execute();
        const inputIds = [...new Set([...unreadUsers.map(item => item.id), ...delivered.map(item => item.id)])];
        await this.markInputs(discussion.id, inputIds, "failed", runId);
      }
      await this.journal.write(discussion.id, "run_completed", { status: "failed", memberId: member.id, error: errText }, runId);
      throw error;
    } finally {
      this.emit("change", discussion.id);
    }
  }

  private async run(discussion: Selectable<AgentDiscussionTable>, job: Job) {
    const { id } = discussion;
    const maxRelaySteps = this.options.maxRelaySteps ?? 6;
    const deadline = this.options.discussionTimeoutMs !== undefined
      ? setTimeout(() => { job.controller.abort(new Error("任务超过时间预算")); job.wake(); }, this.options.discussionTimeoutMs)
      : undefined;
    const queue: QueueItem[] = [];

    try {
      while (true) {
        await this.waitWhilePaused(id, job);
        const detail = (await this.details(id))!;
        const memberKinds = detail.members.map(member => member.kind);
        const mode = detail.discussion.collaborationMode || "leader";

        const unreadUsers = detail.messages.filter(isPendingUserInput);
        for (const msg of unreadUsers) {
          const target = msg.recipient && memberKinds.includes(msg.recipient) ? msg.recipient : detail.discussion.hostKind;
          if (!queue.some(item => item.kind === target)) queue.push({ kind: target, triggerMessageId: msg.id });
        }

        if (!queue.length) {
          if (detail.messages.length === 0) {
            queue.push({ kind: detail.discussion.hostKind });
          } else {
            const lastAgentMsg = [...detail.messages].reverse().find(msg => msg.sender !== "user");
            if (lastAgentMsg) {
              await this.database.updateTable("agent_discussions").set({ result: lastAgentMsg.text, updatedAt: now() }).where("id", "=", id).execute();
            }
            job.finishing = true;
            await this.setStatus(id, "waiting_user", null);
            return;
          }
        }

        const currentRelay = detail.discussion.relayCount ?? 0;
        if (currentRelay >= maxRelaySteps) {
          await this.setStatus(id, "waiting_continue", null);
          await this.waitWhilePaused(id, job);
          continue;
        }

        const next = queue.shift()!;
        const { message, mentions } = await this.invoke(detail.discussion, job, next.kind, next.triggerMessageId);
        const nextRelay = currentRelay + 1;
        await this.database.updateTable("agent_discussions").set({ relayCount: nextRelay, stage: detail.discussion.stage + 1, updatedAt: now() }).where("id", "=", id).execute();

        if (mentions.length > 0) {
          for (const target of mentions) {
            queue.push({ kind: target, triggerMessageId: message.id });
          }
        } else if (mode === "leader" && next.kind !== detail.discussion.hostKind && memberKinds.length > 1) {
          if (!queue.some(item => item.kind === detail.discussion.hostKind)) {
            queue.push({ kind: detail.discussion.hostKind, triggerMessageId: message.id });
          }
        }
      }
    } catch (error) {
      const currentStatus = (await this.database.selectFrom("agent_discussions").select("status").where("id", "=", id).executeTakeFirst())?.status;
      if (currentStatus !== "cancelled") {
        const reason = job.controller.signal.reason instanceof Error ? job.controller.signal.reason : error;
        await this.setStatus(id, "failed", reason instanceof Error ? reason.message : "任务执行失败");
      }
    } finally {
      if (deadline) clearTimeout(deadline);
      this.denyAllApprovals(id);
      await Promise.allSettled([...job.sessions.values()].map(session => session.close()));
      await this.database.updateTable("agent_members").set({ status: "stopped" })
        .where("discussionId", "=", id).where("status", "in", ["starting", "running", "ready", "waiting_approval"]).execute();
      const finalStatus = (await this.database.selectFrom("agent_discussions").select("status").where("id", "=", id).executeTakeFirst())?.status;
      if (finalStatus === "cancelled") {
        await this.database.updateTable("agent_members").set({ status: "stopped" }).where("discussionId", "=", id).execute();
      }
      const states = await this.database.selectFrom("agent_members").select(["id", "status"]).where("discussionId", "=", id).execute();
      await this.journal.write(id, "members_stopped", { members: states });
      this.jobs.delete(id);
      this.emit("change", id);
    }
  }

  async close() {
    this.closed = true;
    for (const [id, job] of this.jobs.entries()) {
      this.denyAllApprovals(id);
      job.controller.abort(new Error("应用关闭，任务已中断"));
      job.wake();
    }
    await Promise.all([...this.jobs.values()].map(job => job.done));
    this.emit("shutdown");
  }
}
