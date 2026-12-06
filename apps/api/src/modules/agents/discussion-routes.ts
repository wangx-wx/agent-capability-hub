import { randomUUID } from "node:crypto";
import type { Router, Request } from "express";
import type { Kysely } from "kysely";
import type { DatabaseSchema } from "../../database/schema.js";
import { AGENT_KINDS, type AgentKind } from "./session.js";
import { Discussions, type DiscussionOptions } from "./discussions.js";
import { registerDiscussionEvents } from "./events.js";
import { registerTranscripts } from "./transcript-routes.js";
import {
  buildTeamPrompt,
  DEFAULT_COLLABORATION_PROTOCOL,
  DEFAULT_ROLE,
  DEFAULT_TEAM_PROTOCOL,
  ROLE_TEMPLATES,
} from "./team-prompt.js";

export function registerDiscussions(router: Router, database: Kysely<DatabaseSchema>, options: DiscussionOptions, canAccess: (request: Request) => Promise<boolean>) {
  const discussions = new Discussions(database, options);
  registerDiscussionEvents(router, discussions, canAccess);
  registerTranscripts(router, database, options.sessionRoots, discussions);

  router.get("/agent-discussions/prompt-defaults", (_request, response) => {
    response.json({
      defaultRole: DEFAULT_ROLE,
      roleTemplates: ROLE_TEMPLATES,
      teamProtocol: DEFAULT_TEAM_PROTOCOL,
      collaborationProtocol: DEFAULT_COLLABORATION_PROTOCOL,
    });
  });

  router.post("/agent-discussions/prompt-preview", async (request, response) => {
    const { workspaceId, title = "", kind, participants, teamProtocol, collaborationProtocol } = request.body ?? {};
    if (!AGENT_KINDS.includes(kind) || !Array.isArray(participants) || participants.length < 1) {
      response.status(400).json({ error: "预览参数无效" });
      return;
    }
    const workspace = typeof workspaceId === "string"
      ? await database.selectFrom("agent_workspaces").select("path").where("id", "=", workspaceId).executeTakeFirst()
      : undefined;
    const members = participants
      .filter((member: any) => member && AGENT_KINDS.includes(member.kind))
      .map((member: any) => ({
        kind: member.kind as string,
        role: typeof member.role === "string" ? member.role : "",
        prompt: typeof member.prompt === "string" ? member.prompt : "",
      }));
    const preview = buildTeamPrompt({
      kind: kind as AgentKind,
      workspacePath: workspace?.path ?? "（待选择项目目录）",
      title: typeof title === "string" && title.trim() ? title.trim() : "（待填写任务名称）",
      members,
      teamProtocol: typeof teamProtocol === "string" ? teamProtocol : undefined,
      collaborationProtocol: typeof collaborationProtocol === "string" ? collaborationProtocol : undefined,
    });
    response.json(preview);
  });

  router.get("/agent-discussions", async (_request, response) => {
    response.json({ discussions: await database.selectFrom("agent_discussions").selectAll().orderBy("createdAt", "desc").execute() });
  });

  router.post("/agent-discussions", async (request, response) => {
    const {
      workspaceId, title, participants,
      mode = "workspace_write", permissionMode = "full_auto", collaborationMode = "leader",
      teamProtocol, collaborationProtocol,
    } = request.body ?? {};
    if (
      typeof title !== "string" || !title.trim() || title.length > 200
      || !Array.isArray(participants) || participants.length < 1 || participants.length > 4
      || participants.some((member: any) =>
        !member || !AGENT_KINDS.includes(member.kind)
        || (member.role !== undefined && (typeof member.role !== "string" || member.role.length > 500))
        || (member.prompt !== undefined && (typeof member.prompt !== "string" || Buffer.byteLength(member.prompt) > 16384))
        || (member.enableMcp !== undefined && typeof member.enableMcp !== "boolean")
        || (member.enableSkills !== undefined && typeof member.enableSkills !== "boolean"))
      || new Set(participants.map((member: any) => member.kind)).size !== participants.length
      || (teamProtocol !== undefined && (typeof teamProtocol !== "string" || Buffer.byteLength(teamProtocol) > 8192))
      || (collaborationProtocol !== undefined && (typeof collaborationProtocol !== "string" || Buffer.byteLength(collaborationProtocol) > 8192))
    ) {
      response.status(400).json({ error: "请填写任务名称并选择 1–4 位不同 Agent" });
      return;
    }
    if (!["full_auto", "workspace_approval"].includes(permissionMode)) {
      response.status(400).json({ error: "权限模式需为全自动放行或工作区审批" });
      return;
    }
    const hostKind = request.body.hostKind ?? participants[0].kind;
    if (!participants.some((member: any) => member.kind === hostKind) || !["leader", "direct"].includes(collaborationMode)) {
      response.status(400).json({ error: "主理人必须属于参与者，协作模式需为队长协调或自由接力" });
      return;
    }
    const workspace = typeof workspaceId === "string"
      ? await database.selectFrom("agent_workspaces").select(["id", "path"]).where("id", "=", workspaceId).executeTakeFirst()
      : undefined;
    if (!workspace) {
      response.status(400).json({ error: "请选择已登记的工作区" });
      return;
    }
    const hasProtocolOverride =
      (typeof teamProtocol === "string" && teamProtocol.trim() && teamProtocol.trim() !== DEFAULT_TEAM_PROTOCOL)
      || (typeof collaborationProtocol === "string" && collaborationProtocol.trim() && collaborationProtocol.trim() !== DEFAULT_COLLABORATION_PROTOCOL);
    const normalizedMembers = participants.map((member: any) => ({
      kind: member.kind as AgentKind,
      role: typeof member.role === "string" ? member.role : "",
      prompt: typeof member.prompt === "string" ? member.prompt : "",
      enableMcp: member.enableMcp !== false,
      enableSkills: member.enableSkills !== false,
    }));
    const now = new Date().toISOString();
    const discussion = {
      id: randomUUID(),
      workspaceId,
      hostKind,
      mode: ["readonly", "workspace_write"].includes(mode) ? mode : "workspace_write",
      permissionMode,
      collaborationMode,
      relayCount: 0,
      title: title.trim(),
      status: "draft",
      result: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    await database.transaction().execute(async (transaction) => {
      await transaction.insertInto("agent_discussions").values(discussion).execute();
      await transaction.insertInto("agent_members").values(normalizedMembers.map((member, position) => ({
        id: randomUUID(),
        discussionId: discussion.id,
        kind: member.kind,
        role: member.role,
        prompt: hasProtocolOverride
          ? buildTeamPrompt({
            kind: member.kind,
            workspacePath: workspace.path,
            title: discussion.title,
            members: normalizedMembers,
            teamProtocol: typeof teamProtocol === "string" ? teamProtocol : undefined,
            collaborationProtocol: typeof collaborationProtocol === "string" ? collaborationProtocol : undefined,
          }).prompt
          : member.prompt,
        position,
        sessionId: null,
        status: "pending",
        error: null,
        enableMcp: member.enableMcp ? 1 : 0,
        enableSkills: member.enableSkills ? 1 : 0,
      }))).execute();
    });
    response.status(201).json(await discussions.details(discussion.id));
  });

  router.get("/agent-discussions/:id", async (request, response) => {
    const detail = await discussions.details(request.params.id);
    if (!detail) { response.status(404).json({ error: "话题不存在" }); return; }
    response.json(detail);
  });

  router.delete("/agent-discussions/:id", async (request, response) => {
    const deleted = await discussions.remove(request.params.id);
    if (!deleted) { response.status(404).json({ error: "话题不存在" }); return; }
    response.json({ deleted: true, id: request.params.id });
  });

  router.get("/agent-discussions/:id/agents/:kind/prompt", async (request, response) => {
    const { id, kind } = request.params;
    const detail = await discussions.details(id);
    if (!detail) { response.status(404).json({ error: "话题不存在" }); return; }
    if (!AGENT_KINDS.includes(kind as AgentKind) || !detail.members.some(member => member.kind === kind)) {
      response.status(404).json({ error: "任务成员不存在" });
      return;
    }
    const workspace = await database.selectFrom("agent_workspaces").select("path").where("id", "=", detail.discussion.workspaceId).executeTakeFirst();
    const preview = buildTeamPrompt({
      kind: kind as AgentKind,
      workspacePath: workspace?.path ?? "",
      title: detail.discussion.title,
      members: detail.members.map(item => ({ kind: item.kind, role: item.role, prompt: item.prompt })),
    });
    response.json(preview);
  });

  router.get("/agent-discussions/:id/runs/:runId", async (request, response) => {
    const run = await database.selectFrom("agent_runs").selectAll().where("discussionId", "=", request.params.id).where("id", "=", request.params.runId).executeTakeFirst();
    if (!run) { response.status(404).json({ error: "运行不存在" }); return; }
    response.json({ run, events: [] });
  });

  for (const action of ["start", "pause", "cancel"] as const) {
    router.post(`/agent-discussions/:id/${action}`, async (request, response) => {
      try { await discussions[action](request.params.id); response.status(202).json(await discussions.details(request.params.id)); }
      catch (error) { response.status(409).json({ error: error instanceof Error ? error.message : "操作失败" }); }
    });
  }

  router.post("/agent-discussions/:id/continue", async (request, response) => {
    try { await discussions.continueRelay(request.params.id); response.status(202).json(await discussions.details(request.params.id)); }
    catch (error) { response.status(409).json({ error: error instanceof Error ? error.message : "操作失败" }); }
  });

  router.post("/agent-discussions/:id/approvals/:approvalId", async (request, response) => {
    const decision = request.body?.decision;
    const optionId = typeof request.body?.optionId === "string" ? request.body.optionId : undefined;
    if (decision !== "allow" && decision !== "allow_session" && decision !== "deny") {
      response.status(400).json({ error: "审批决定必须为 allow、allow_session 或 deny" });
      return;
    }
    try {
      await discussions.resolveApproval(request.params.id, request.params.approvalId, { decision, optionId });
      response.json(await discussions.details(request.params.id));
    } catch (error) {
      response.status(404).json({ error: error instanceof Error ? error.message : "审批处理失败" });
    }
  });

  router.post("/agent-discussions/:id/messages", async (request, response) => {
    const text = request.body?.text;
    if (typeof text !== "string" || !text.trim() || Buffer.byteLength(text) > 16384) {
      response.status(400).json({ error: "请填写不超过 16 KiB 的补充要求" });
      return;
    }
    const recipient = request.body.recipient;
    if (recipient !== undefined && (typeof recipient !== "string" || !(AGENT_KINDS as readonly string[]).includes(recipient))) {
      response.status(400).json({ error: "补充接收者无效" });
      return;
    }
    try {
      await discussions.addInput(request.params.id, text.trim(), recipient);
      response.status(201).json(await discussions.details(request.params.id));
    } catch (error) {
      response.status(409).json({ error: error instanceof Error ? error.message : "操作失败" });
    }
  });

  return discussions;
}
