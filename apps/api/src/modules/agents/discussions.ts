import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type { Kysely, Selectable } from "kysely";
import type { AgentAssignmentTable, AgentDiscussionTable, DatabaseSchema } from "../../database/schema.js";
import { startAgent, type AgentKind, type AgentOptions, type AgentSession } from "./session.js";
import { ActionError, parseAction, type TeamAction } from "./actions.js";
import { AgentJournal } from "./journal.js";
import { captureChanges } from "./changes.js";
import { WorkspaceWrites } from "./workspace-writes.js";
import type { AgentCommand } from "./process.js";
import type { SessionRoots } from "./transcript-files.js";

export interface DiscussionOptions extends AgentOptions { discussionTimeoutMs?: number; contextBytes?: number; folderPicker?: AgentCommand; sessionRoots?: SessionRoots }
type Job = { controller: AbortController; done: Promise<void>; sessions: Map<string, AgentSession>; wake: () => void };
const now = () => new Date().toISOString();

export class Discussions extends EventEmitter {
  private jobs = new Map<string, Job>();
  private closed = false;
  private journal: AgentJournal;
  private writes = new WorkspaceWrites();
  constructor(private database: Kysely<DatabaseSchema>, private options: DiscussionOptions = {}) {
    super(); this.journal = new AgentJournal(database); this.journal.on("event", value => this.emit("event", value));
  }

  async details(id: string, database = this.database) {
    const discussion = await database.selectFrom("agent_discussions").selectAll().where("id", "=", id).executeTakeFirst();
    if (!discussion) return undefined;
    const members = await database.selectFrom("agent_members").selectAll().where("discussionId", "=", id).orderBy("position").execute();
    const messages = await database.selectFrom("agent_messages").selectAll().where("discussionId", "=", id).orderBy("sequence").execute();
    const assignments = await database.selectFrom("agent_assignments").selectAll().where("discussionId", "=", id).orderBy("round").execute();
    const runs = await database.selectFrom("agent_runs").select(["id", "sequence", "assignmentId", "kind", "role", "mode", "status", "sessionId", "error", "startedAt", "completedAt", "partialText"])
      .where("discussionId", "=", id).orderBy("sequence").execute();
    return { discussion, members: members.map(member => ({ ...member, text: runs.filter(run => run.kind === member.kind && run.status === "running").at(-1)?.partialText ?? "" })),
      messages: messages.map(message => ({ ...message, replyTo: JSON.parse(message.replyTo) as string[] })), assignments, runs };
  }
  async snapshot(id: string) {
    return this.database.transaction().execute(async transaction => ({ detail: await this.details(id, transaction),
      cursor: (await transaction.selectFrom("agent_run_events").select("sequence").where("discussionId", "=", id).orderBy("sequence", "desc").executeTakeFirst())?.sequence ?? 0 }));
  }
  async eventsAfter(id: string, cursor: number) {
    const events = await this.database.selectFrom("agent_run_events").selectAll().where("discussionId", "=", id).where("sequence", ">", cursor).orderBy("sequence").limit(100).execute();
    return events.map(event => ({ ...event, data: JSON.parse(event.data) }));
  }

  async start(id: string) {
    if (this.closed) throw new Error("应用正在关闭");
    const detail = await this.details(id);
    if (this.closed) throw new Error("应用正在关闭");
    const active = this.jobs.get(id);
    if (!detail) throw new Error("话题不存在");
    if (active && ["paused", "waiting_user"].includes(detail.discussion.status)) { await this.setStatus(id, "running"); active.wake(); return; }
    if (active || !["draft", "failed", "interrupted"].includes(detail.discussion.status)) throw new Error("话题当前不能启动");
    const controller = new AbortController();
    let finish!: () => void;
    const done = new Promise<void>(resolve => { finish = resolve; });
    const job: Job = { controller, done, sessions: new Map(), wake: () => undefined };
    this.jobs.set(id, job);
    try { await this.setStatus(id, "running", null); void this.run(detail.discussion, job).then(finish, finish); }
    catch (error) { this.jobs.delete(id); finish(); throw error; }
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
    const job = this.jobs.get(id); job?.controller.abort(); job?.wake(); await job?.done;
  }
  async addInput(id: string, text: string, recipient?: string) {
    let resumed = false;
    const message = await this.database.transaction().execute(async transaction => {
      const discussion = await transaction.selectFrom("agent_discussions").selectAll().where("id", "=", id).executeTakeFirst();
      if (!discussion || ["completed", "cancelled"].includes(discussion.status)) throw new Error("话题已结束");
      const target = recipient ?? discussion.hostKind;
      if (!await transaction.selectFrom("agent_members").select("id").where("discussionId", "=", id).where("kind", "=", target).executeTakeFirst()) throw new Error("接收者不属于本任务");
      const message = await transaction.insertInto("agent_messages").values({ id: randomUUID(), discussionId: id, stage: discussion.stage, sender: "user", recipient: target,
        inputStatus: "queued", text, replyTo: "[]", createdAt: now() }).returningAll().executeTakeFirstOrThrow();
      if (discussion.status === "waiting_user" && target === discussion.hostKind) {
        await transaction.updateTable("agent_discussions").set({ status: "running" }).where("id", "=", id).execute(); resumed = true;
      }
      return message;
    });
    this.jobs.get(id)?.wake(); this.emit("change", id);
    await this.journal.write(id, "message", { message: { ...message, replyTo: JSON.parse(message.replyTo) } });
    if (resumed) await this.journal.write(id, "task_status", { status: "running" });
    const running = await this.database.selectFrom("agent_runs").selectAll().where("discussionId", "=", id).where("kind", "=", message.recipient!).where("status", "=", "running").orderBy("sequence", "desc").executeTakeFirst();
    const session = running && this.jobs.get(id)?.sessions.get(`${running.kind}:${running.mode}`);
    const nativePrompt = `用户给你的定向补充 inputId:${message.id}。请在当前任务中处理；在最终 JSON 的 handledInputs 数组中列出此 ID，确认实际处理完成：\n${text}`;
    if (running && session && await session.supplement(nativePrompt)) {
      await this.database.updateTable("agent_messages").set({ inputStatus: "delivered", deliveryRunId: running.id }).where("id", "=", message.id).execute();
      await this.journal.write(id, "input_status", { ids: [message.id], status: "delivered", nativePrompt }, running.id);
    }
  }
  private async setStatus(id: string, status: string, error?: string | null) {
    await this.database.updateTable("agent_discussions").set({ status, updatedAt: now(), ...(error !== undefined ? { error } : {}) }).where("id", "=", id).execute();
    this.emit("change", id);
    await this.journal.write(id, "task_status", { status, ...(error !== undefined ? { error } : {}) });
  }
  private async ready(id: string, job: Job) {
    while (["paused", "waiting_user"].includes((await this.details(id))!.discussion.status) && !job.controller.signal.aborted) {
      await new Promise<void>(resolve => { job.wake = resolve; });
    }
    job.controller.signal.throwIfAborted();
  }
  private async invoke(discussion: Selectable<AgentDiscussionTable>, job: Job, kind: string, role: string, assignment?: Selectable<AgentAssignmentTable>, correction?: string, locked = false): Promise<TeamAction> {
    await this.ready(discussion.id, job);
    const detail = (await this.details(discussion.id))!;
    const member = detail.members.find(value => value.kind === kind)!;
    const mode = assignment?.mode === "workspace_write" ? "workspace_write" : "readonly";
    const sessionKey = `${kind}:${mode}`;
    const workspace = await this.database.selectFrom("agent_workspaces").selectAll().where("id", "=", discussion.workspaceId).executeTakeFirstOrThrow();
    if (mode === "workspace_write" && !locked) return this.writes.run(workspace.path, job.controller.signal, () => this.invoke(discussion, job, kind, role, assignment, correction, true));
    let session = job.sessions.get(sessionKey);
    if (!session) {
      await this.database.updateTable("agent_members").set({ status: "starting", error: null }).where("id", "=", member.id).execute();
      this.emit("change", discussion.id);
      await this.journal.write(discussion.id, "member_status", { id: member.id, status: "starting", error: null });
      const previous = await this.database.selectFrom("agent_runs").select("sessionId").where("discussionId", "=", discussion.id).where("kind", "=", kind).where("mode", "=", mode)
        .where("sessionId", "is not", null).orderBy("sequence", "desc").executeTakeFirst();
      try { session = await startAgent(kind as AgentKind, workspace.path, { ...this.options, mode, resumeSessionId: previous?.sessionId ?? undefined, signal: job.controller.signal }); }
      catch (error) {
        if (!job.controller.signal.aborted) {
          const message = error instanceof Error ? error.message : "启动失败";
          await this.database.updateTable("agent_members").set({ status: "failed", error: message }).where("id", "=", member.id).execute();
          await this.journal.write(discussion.id, "member_status", { id: member.id, status: "failed", error: message });
        }
        throw error;
      }
      job.sessions.set(sessionKey, session);
    }
    const reports = await this.database.selectFrom("agent_runs").select(["kind", "action"]).where("discussionId", "=", discussion.id).where("role", "=", "worker").where("status", "=", "completed").orderBy("sequence").execute();
    const latestReports = new Map(reports.map(value => [value.kind, { agent: value.kind, ...JSON.parse(value.action!) }]));
    const plan = assignment?.plan ?? detail.assignments.at(-1)?.plan ?? "";
    const instruction = role === "host"
      ? '只输出一个顶层 JSON 对象，不要使用 payload 或嵌套动作。派工示例：{"action":"dispatch","plan":"你的初稿或修订方案","assignments":[{"agent":"成员kind","task":"具体任务","mode":"readonly"}]}。询问用户示例：{"action":"ask_user","question":"具体问题"}。结项示例：{"action":"finish","result":"汇报结果","questions":[],"uncertainties":[]}。先邀请成员评审；收齐报告且解决疑问后才能结项。如果 authorization 是 workspace_write，方案评审通过后还需分配 mode=workspace_write 的实施工作并验收。仅在 authorization 已允许时可实施；不能扩大权限。'
      : '只输出一个顶层 JSON 对象，示例：{"action":"report","status":"completed","summary":"结果、依据及测试证据","questions":[],"uncertainties":[]}。无法完成则 status=blocked。认真回应具体任务和相关意见；mode=readonly 只阅读，mode=workspace_write 才可实施。不要将建议描述为已执行。';
    const addressed = detail.messages.filter(value => value.sender === "user" && (value.recipient ?? discussion.hostKind) === kind);
    const inputs = [...addressed.filter(value => value.inputStatus === "responded").slice(-8), ...addressed.filter(value => value.inputStatus !== "responded")];
    const prompt = JSON.stringify({ protocol: "agent-team/v1", role, kind, mode, authorization: discussion.mode, instruction, goal: discussion.goal, background: discussion.background,
      task: assignment?.task ?? "分析任务，组织成员讨论并汇报", plan, members: detail.members.map(value => ({ kind: value.kind, role: value.role })),
      reports: [...latestReports.values()], inputs, correction: correction ? `已有工作不会撤销，请保留已执行结果，只修正输出格式，不重复工具或文件操作。${correction}` : undefined });
    if (Buffer.byteLength(prompt) > (this.options.contextBytes ?? 65536)) throw new Error("上下文超过预算，请缩小任务范围");
    const runId = randomUUID();
    await this.database.insertInto("agent_runs").values({ id: runId, discussionId: discussion.id, assignmentId: assignment?.id ?? null, kind, role,
      mode: assignment?.mode ?? "readonly", prompt, status: "running", output: null, action: null, sessionId: session.id, error: null, startedAt: now(), completedAt: null }).execute();
    await this.database.updateTable("agent_members").set({ status: "running", sessionId: session.id }).where("id", "=", member.id).execute();
    this.emit("change", discussion.id);
    const run = await this.database.selectFrom("agent_runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
    const { prompt: _prompt, output: _output, action: _action, ...runInfo } = run;
    await this.journal.write(discussion.id, "run_started", { run: runInfo, memberId: member.id }, runId);
    let before: Awaited<ReturnType<typeof captureChanges>> | undefined;
    let changesRecorded = false;
    try {
      before = mode === "workspace_write" ? await captureChanges(workspace.path) : undefined;
      const freshInputs = inputs.filter(value => value.inputStatus !== "responded");
      let delivered = false;
      let delivery = Promise.resolve();
      const output = await session.run(prompt, undefined, event => {
        this.journal.push(discussion.id, event.type, event, runId);
        if (!delivered && freshInputs.length) {
          delivered = true;
          delivery = (async () => {
            await this.database.updateTable("agent_messages").set({ inputStatus: "delivered" }).where("id", "in", freshInputs.map(value => value.id)).where("inputStatus", "!=", "responded").execute();
            await this.journal.write(discussion.id, "input_status", { ids: freshInputs.map(value => value.id), status: "delivered" }, runId);
          })();
        }
      });
      await delivery;
      await this.journal.flush();
      if (before) {
        const changes = { before, after: await captureChanges(workspace.path) };
        await this.database.updateTable("agent_runs").set({ changes: JSON.stringify(changes) }).where("id", "=", runId).execute();
        await this.journal.write(discussion.id, "changes", changes, runId);
        changesRecorded = true;
      }
      job.controller.signal.throwIfAborted();
      const action = parseAction(output, role, detail.members.map(value => value.kind), discussion.hostKind, discussion.mode, [...latestReports.values()]);
      const injected = await this.database.selectFrom("agent_messages").select("id").where("deliveryRunId", "=", runId).execute();
      const handledInjected = action.action === "ask_user" ? [] : injected.filter(value => action.handledInputs?.includes(value.id));
      const inputIds = [...new Set([...inputs.map(value => value.id), ...handledInjected.map(value => value.id)])];
      if (inputIds.length) {
        await this.database.updateTable("agent_messages").set({ inputStatus: "responded" }).where("id", "in", inputIds).execute();
        await this.journal.write(discussion.id, "input_status", { ids: inputIds, status: "responded" });
      }
      await this.database.updateTable("agent_runs").set({ status: "completed", output, action: JSON.stringify(action), sessionId: session.id, completedAt: now() }).where("id", "=", runId).execute();
      const message = await this.database.insertInto("agent_messages").values({ id: randomUUID(), discussionId: discussion.id, stage: detail.discussion.stage, sender: kind,
        text: action.action === "dispatch" ? action.plan : action.action === "finish" ? action.result : action.action === "report"
          ? [action.summary, ...action.questions.map(value => `待解决疑问：${value}`), ...action.uncertainties.map(value => `不确定事项：${value}`)].join("\n") : action.question,
        replyTo: JSON.stringify(detail.messages.map(value => value.id)), createdAt: now() }).returningAll().executeTakeFirstOrThrow();
      await this.database.updateTable("agent_members").set({ status: "ready", error: null, lastSequence: detail.messages.at(-1)?.sequence ?? 0 }).where("id", "=", member.id).execute();
      await this.journal.write(discussion.id, "message", { message: { ...message, replyTo: JSON.parse(message.replyTo) } }, runId);
      await this.journal.write(discussion.id, "run_completed", { status: "completed", memberId: member.id }, runId);
      return action;
    } catch (error) {
      if (before && !changesRecorded) {
        const changes = { before, after: await captureChanges(workspace.path) };
        await this.database.updateTable("agent_runs").set({ changes: JSON.stringify(changes) }).where("id", "=", runId).execute();
        await this.journal.write(discussion.id, "changes", changes, runId);
      }
      await this.database.updateTable("agent_runs").set({ status: "failed", error: error instanceof Error ? error.message : "运行失败", completedAt: now() }).where("id", "=", runId).execute();
      await this.database.updateTable("agent_members").set({ status: "failed", error: error instanceof Error ? error.message : "运行失败" }).where("id", "=", member.id).execute();
      await this.journal.write(discussion.id, "run_completed", { status: "failed", memberId: member.id, error: error instanceof Error ? error.message : "运行失败" }, runId);
      if (error instanceof ActionError && !correction && !job.controller.signal.aborted) return this.invoke(discussion, job, kind, role, assignment, error.message, locked);
      throw error;
    } finally { this.emit("change", discussion.id); }
  }
  private async run(discussion: Selectable<AgentDiscussionTable>, job: Job) {
    const { id } = discussion;
    const deadline = setTimeout(() => { job.controller.abort(new Error("任务超过时间预算")); job.wake(); }, this.options.discussionTimeoutMs ?? (discussion.mode === "workspace_write" ? 1_800_000 : 900_000));
    try {
      while (true) {
        await this.ready(id, job);
        const pending = await this.database.selectFrom("agent_assignments").selectAll().where("discussionId", "=", id).where("status", "!=", "completed").orderBy("round").execute();
        const execute = async (assignment: Selectable<AgentAssignmentTable>) => {
          await this.database.updateTable("agent_assignments").set({ status: "running" }).where("id", "=", assignment.id).execute();
          const report = await this.invoke(discussion, job, assignment.agent, "worker", assignment);
          if (report.action !== "report") throw new Error("成员未返回有效报告");
          await this.database.updateTable("agent_assignments").set({ status: "completed" }).where("id", "=", assignment.id).execute();
        };
        const results = await Promise.allSettled(pending.filter(value => value.mode === "readonly").map(execute));
        const failure = results.find(result => result.status === "rejected");
        if (failure?.status === "rejected") throw failure.reason;
        for (const assignment of pending.filter(value => value.mode === "workspace_write")) await execute(assignment);
        const additions = await this.database.selectFrom("agent_messages").selectAll().where("discussionId", "=", id).where("sender", "=", "user")
          .where("inputStatus", "!=", "responded").where("recipient", "!=", discussion.hostKind).execute();
        if (additions.length) {
          for (const agent of new Set(additions.map(value => value.recipient!))) {
            const previous = await this.database.selectFrom("agent_assignments").selectAll().where("discussionId", "=", id).where("agent", "=", agent).orderBy("round", "desc").executeTakeFirst();
            const assignment = { id: randomUUID(), discussionId: id, round: (await this.details(id))!.discussion.stage, agent,
              task: `处理针对你的补充，并更新上一项工作的结论：${previous?.task ?? "分析任务"}`, plan: previous?.plan ?? "", mode: previous?.mode ?? "readonly", status: "queued", createdAt: now() };
            await this.database.insertInto("agent_assignments").values(assignment).execute();
          }
          continue;
        }
        const action = await this.invoke(discussion, job, discussion.hostKind, "host");
        if (action.action === "ask_user") {
          const waiting = await this.database.transaction().execute(async transaction => {
            const unread = await transaction.selectFrom("agent_messages").select("id").where("discussionId", "=", id).where("sender", "=", "user")
              .where("recipient", "=", discussion.hostKind).where("inputStatus", "!=", "responded").executeTakeFirst();
            if (unread) return false;
            await transaction.updateTable("agent_discussions").set({ status: "waiting_user", updatedAt: now() }).where("id", "=", id).execute();
            return true;
          });
          if (waiting) await this.journal.write(id, "task_status", { status: "waiting_user" });
          continue;
        }
        if (action.action === "finish") {
          const completed = await this.database.transaction().execute(async transaction => {
            const unread = await transaction.selectFrom("agent_messages").select("id").where("discussionId", "=", id).where("sender", "=", "user")
              .where(eb => eb.or([eb("inputStatus", "is", null), eb("inputStatus", "!=", "responded")])).executeTakeFirst();
            if (unread) return false;
            await transaction.updateTable("agent_discussions").set({ status: "completed", result: action.result, updatedAt: now() }).where("id", "=", id).execute();
            return true;
          });
          if (!completed) continue;
          await this.journal.write(id, "task_status", { status: "completed", result: action.result });
          return;
        }
        if (action.action !== "dispatch") throw new Error("主持人未返回有效派工动作");
        const detail = (await this.details(id))!;
        const round = detail.discussion.stage + 1;
        await this.database.transaction().execute(async transaction => {
          await transaction.insertInto("agent_assignments").values(action.assignments.map((value: any) => ({ id: randomUUID(), discussionId: id, round,
            agent: value.agent, task: value.task, plan: action.plan, mode: value.mode, status: "queued", createdAt: now() }))).execute();
          await transaction.updateTable("agent_discussions").set({ stage: round }).where("id", "=", id).execute();
        });
        this.emit("change", id);
        await this.journal.write(id, "assignments", { assignments: (await this.details(id))!.assignments, stage: round });
      }
    } catch (error) {
      if ((await this.details(id))?.discussion.status !== "cancelled") {
        const reason = job.controller.signal.reason instanceof Error ? job.controller.signal.reason : error;
        await this.setStatus(id, "failed", reason instanceof Error ? reason.message : "任务执行失败");
      }
    } finally {
      clearTimeout(deadline);
      await Promise.allSettled([...job.sessions.values()].map(session => session.close()));
      const status = (await this.database.selectFrom("agent_discussions").select("status").where("id", "=", id).executeTakeFirst())?.status;
      let stopping = this.database.updateTable("agent_members").set({ status: "stopped" }).where("discussionId", "=", id).where("status", "!=", "failed");
      if (status !== "cancelled") stopping = stopping.where("status", "!=", "pending");
      await stopping.execute();
      const states = await this.database.selectFrom("agent_members").select(["id", "status"]).where("discussionId", "=", id).execute();
      await this.journal.write(id, "members_stopped", { members: states });
      this.jobs.delete(id); this.emit("change", id);
    }
  }
  async close() {
    this.closed = true;
    for (const job of this.jobs.values()) { job.controller.abort(new Error("应用关闭，任务已中断")); job.wake(); }
    await Promise.all([...this.jobs.values()].map(job => job.done)); this.emit("shutdown");
  }
}
