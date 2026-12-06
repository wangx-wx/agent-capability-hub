import { useEffect, useState, type FormEvent } from "react";
import { Eye, RotateCcw } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import {
  AGENT_NAMES,
  DEFAULT_AGENT_ROLE,
  ROLE_PRESETS,
  type AgentKind,
  type AgentWorkspace,
  type CodingAgent,
  type CollaborationMode,
  type PermissionMode,
  type TeamPromptPreview,
} from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar } from "./AgentBrandIcon";
import { Badge, Button, CopyButton, Field, Input, Modal, Select, Textarea, cn } from "./ui";

interface PromptDefaultsResponse {
  defaultRole: string;
  teamProtocol: string;
  collaborationProtocol: string;
}

export interface CreateTaskPayload {
  workspaceId: string;
  title: string;
  hostKind: AgentKind;
  collaborationMode: CollaborationMode;
  permissionMode: PermissionMode;
  teamProtocol?: string;
  collaborationProtocol?: string;
  participants: Array<{ kind: AgentKind; role: string; prompt: string; enableMcp: boolean; enableSkills: boolean }>;
}

const defaultCapabilities = (): Record<AgentKind, { enableMcp: boolean; enableSkills: boolean }> => ({
  codex: { enableMcp: true, enableSkills: true },
  claude: { enableMcp: true, enableSkills: true },
  antigravity: { enableMcp: true, enableSkills: true },
  pi: { enableMcp: true, enableSkills: true },
});

export function AgentCreateTaskModal({
  open,
  onOpenChange,
  initialWorkspaceId,
  workspaces,
  agents,
  busy,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialWorkspaceId: string;
  workspaces: AgentWorkspace[];
  agents: CodingAgent[];
  busy: boolean;
  error: string;
  onSubmit: (payload: CreateTaskPayload) => Promise<void>;
}) {
  const [workspaceId, setWorkspaceId] = useState(initialWorkspaceId);
  const [title, setTitle] = useState("");
  const [roles, setRoles] = useState<Record<AgentKind, string>>({
    codex: DEFAULT_AGENT_ROLE,
    claude: DEFAULT_AGENT_ROLE,
    antigravity: DEFAULT_AGENT_ROLE,
    pi: DEFAULT_AGENT_ROLE,
  });
  const [prompts, setPrompts] = useState<Partial<Record<AgentKind, string>>>({});
  const [capabilities, setCapabilities] = useState(defaultCapabilities);
  const [chosen, setChosen] = useState<AgentKind[]>(["codex", "pi"]);
  const [collaborationMode, setCollaborationMode] = useState<CollaborationMode>("direct");
  const [permissionMode, setPermissionMode] = useState<PermissionMode>("full_auto");
  const [hostKind, setHostKind] = useState<AgentKind>("codex");
  const [defaultTeamProtocol, setDefaultTeamProtocol] = useState("");
  const [defaultCollabProtocol, setDefaultCollabProtocol] = useState("");
  const [teamProtocol, setTeamProtocol] = useState("");
  const [collaborationProtocol, setCollaborationProtocol] = useState("");
  const [preview, setPreview] = useState<TeamPromptPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState<AgentKind | null>(null);
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    if (!open) return;
    setWorkspaceId(initialWorkspaceId);
    setPrompts({});
    setCapabilities(defaultCapabilities());
    setPreview(null);
    setPreviewError("");
    let active = true;
    void api<PromptDefaultsResponse>("/api/agent-discussions/prompt-defaults").then(data => {
      if (!active) return;
      setDefaultTeamProtocol(data.teamProtocol);
      setDefaultCollabProtocol(data.collaborationProtocol);
      setTeamProtocol(data.teamProtocol);
      setCollaborationProtocol(data.collaborationProtocol);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [open, initialWorkspaceId]);

  useEffect(() => {
    if (chosen.length && !chosen.includes(hostKind)) setHostKind(chosen[0]);
  }, [chosen, hostKind]);

  const buildParticipants = () => chosen.map(kind => ({
    kind,
    role: roles[kind]?.trim() || DEFAULT_AGENT_ROLE,
    prompt: (prompts[kind] ?? "").trim(),
    enableMcp: capabilities[kind].enableMcp,
    enableSkills: capabilities[kind].enableSkills,
  }));

  const openPreview = async (kind: AgentKind) => {
    setPreviewLoading(kind);
    setPreviewError("");
    try {
      const data = await api<TeamPromptPreview>("/api/agent-discussions/prompt-preview", {
        method: "POST",
        body: JSON.stringify({
          workspaceId,
          title,
          kind,
          participants: buildParticipants(),
          teamProtocol: teamProtocol.trim() || undefined,
          collaborationProtocol: collaborationProtocol.trim() || undefined,
        }),
      });
      setPreview(data);
    } catch (reason) {
      setPreviewError(errorMessage(reason));
    } finally {
      setPreviewLoading(null);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const teamEdited = teamProtocol.trim() && teamProtocol.trim() !== defaultTeamProtocol.trim();
    const collabEdited = collaborationProtocol.trim() && collaborationProtocol.trim() !== defaultCollabProtocol.trim();
    void onSubmit({
      workspaceId,
      title,
      hostKind,
      collaborationMode,
      permissionMode,
      ...(teamEdited ? { teamProtocol: teamProtocol.trim() } : {}),
      ...(collabEdited ? { collaborationProtocol: collaborationProtocol.trim() } : {}),
      participants: buildParticipants(),
    }).then(() => {
      setTitle("");
      setPrompts({});
      setCapabilities(defaultCapabilities());
      setPermissionMode("full_auto");
      setCollaborationMode("direct");
      onOpenChange(false);
    }).catch(() => undefined);
  };

  const protocolModified = (
    (teamProtocol.trim() && teamProtocol.trim() !== defaultTeamProtocol.trim())
    || (collaborationProtocol.trim() && collaborationProtocol.trim() !== defaultCollabProtocol.trim())
  );

  return (
    <>
      <Modal open={open} onOpenChange={onOpenChange} title="新建任务" description="创建后直接在群聊主线中发布任务并 @成员 开始协作。">
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <Field label="项目" htmlFor="discussion-workspace">
            <Select id="discussion-workspace" value={workspaceId} onValueChange={setWorkspaceId} options={workspaces.map(item => ({ value: item.id, label: item.name }))} />
          </Field>
          <Field label="任务名称" htmlFor="discussion-title">
            <Input id="discussion-title" value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：优化登录页交互" required maxLength={200} />
          </Field>
          <Field label="权限模式" htmlFor="discussion-permission-mode">
            <Select
              id="discussion-permission-mode"
              value={permissionMode}
              onValueChange={value => setPermissionMode(value as PermissionMode)}
              options={[
                { value: "full_auto", label: "全自动放行（默认，工作区与命令免审批）" },
                { value: "workspace_approval", label: "工作区审批（越界或关键操作需确认）" },
              ]}
            />
          </Field>
          {permissionMode === "workspace_approval" && chosen.includes("pi") && (
            <p className="text-xs text-[var(--text-tertiary)]">提示：Pi 原生不支持逐条工具审批，将按自主模式执行。</p>
          )}

          <fieldset className="space-y-2.5">
            <legend className="font-semibold text-[13px] mb-2">参与 Agent（1–4 位）</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {agents.map(agent => {
                const selected = chosen.includes(agent.kind);
                const promptValue = prompts[agent.kind] ?? "";
                const theme = AGENT_VISUAL_THEMES[agent.kind];
                return (
                  <div
                    key={agent.kind}
                    style={selected ? { borderColor: theme.borderVar, background: theme.softVar } : undefined}
                    className={cn(
                      "rounded-xl border p-3 space-y-2.5 transition-all",
                      !selected && "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 hover:border-[var(--border-strong)]",
                    )}
                  >
                    <div className="flex items-center gap-2 text-[13px]">
                      <label className="flex gap-2 items-center flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          aria-label={`选择 ${agent.name}`}
                          checked={selected}
                          disabled={!agent.installed}
                          onChange={event => setChosen(list => event.target.checked ? [...list, agent.kind] : list.filter(kind => kind !== agent.kind))}
                        />
                        <AgentAvatar kind={agent.kind} size="sm" />
                        <span className="font-semibold truncate">{agent.name}</span>
                      </label>
                      {selected && (
                        <button
                          type="button"
                          aria-label={`预览新建任务 ${agent.name} 提示词`}
                          disabled={previewLoading === agent.kind}
                          onClick={() => void openPreview(agent.kind)}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--primary)] hover:underline cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Eye size={12} />{previewLoading === agent.kind ? "加载中…" : "预览"}
                        </button>
                      )}
                      {!selected && (
                        <span className="text-[11px] text-[var(--text-tertiary)] shrink-0">{agent.installed ? "已安装" : "未找到"}</span>
                      )}
                    </div>
                    {selected && (
                      <>
                        <Input aria-label={`${agent.name} 职责`} value={roles[agent.kind]} onChange={event => setRoles(values => ({ ...values, [agent.kind]: event.target.value }))} placeholder={DEFAULT_AGENT_ROLE} />
                        <div className="flex flex-wrap gap-1">
                          {ROLE_PRESETS.map(preset => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setRoles(values => ({ ...values, [agent.kind]: preset }))}
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10.5px] border transition-colors cursor-pointer",
                                roles[agent.kind] === preset
                                  ? "border-[var(--primary)]/50 bg-[var(--bg-surface)] text-[var(--primary)] font-medium"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]",
                              )}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              aria-label={`${agent.name} 加载自有 Skills`}
                              checked={capabilities[agent.kind].enableSkills}
                              onChange={event => setCapabilities(values => ({
                                ...values,
                                [agent.kind]: { ...values[agent.kind], enableSkills: event.target.checked },
                              }))}
                            />
                            <span>加载自有 Skills</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              aria-label={`${agent.name} 加载自有 MCP`}
                              checked={capabilities[agent.kind].enableMcp}
                              onChange={event => setCapabilities(values => ({
                                ...values,
                                [agent.kind]: { ...values[agent.kind], enableMcp: event.target.checked },
                              }))}
                            />
                            <span>加载自有 MCP</span>
                          </label>
                        </div>
                        {agent.kind === "antigravity" && !capabilities.antigravity.enableMcp && capabilities.antigravity.enableSkills && (
                          <p className="text-[10.5px] text-[var(--text-tertiary)] leading-4">
                            提示：Antigravity CLI 暂不支持单独关闭全局 MCP，关闭 Skills 时会一并禁用默认自定义项。
                          </p>
                        )}
                        <details className="text-xs">
                          <summary className="cursor-pointer text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]">编辑 {agent.name} 协作提示词</summary>
                          <Textarea
                            aria-label={`${agent.name} 协作提示词`}
                            className="mt-2 min-h-[68px] text-xs"
                            value={promptValue}
                            placeholder="可选：补充针对该成员的额外工作要求（将追加在团队基础协议之后，不覆盖团队规则）"
                            onChange={event => setPrompts(values => ({ ...values, [agent.kind]: event.target.value }))}
                          />
                        </details>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>

          <details className="rounded-md border border-[var(--border-subtle)] px-3 py-2 text-xs">
            <summary className="cursor-pointer flex items-center justify-between text-[var(--text-secondary)]">
              <span>任务级团队与协作规则（可预览与编辑，仅影响当前任务）</span>
              {protocolModified && <Badge tone="info">已自定义</Badge>}
            </summary>
            <div className="mt-3 space-y-3">
              <Field label="团队协议（Team Protocol）" htmlFor="discussion-team-protocol">
                <Textarea
                  id="discussion-team-protocol"
                  className="min-h-[104px] text-xs font-mono leading-5"
                  value={teamProtocol}
                  onChange={event => setTeamProtocol(event.target.value)}
                />
              </Field>
              <Field label="协作与交接规则（Collaboration Protocol）" htmlFor="discussion-collab-protocol">
                <Textarea
                  id="discussion-collab-protocol"
                  className="min-h-[120px] text-xs font-mono leading-5"
                  value={collaborationProtocol}
                  onChange={event => setCollaborationProtocol(event.target.value)}
                />
              </Field>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!protocolModified}
                  onClick={() => { setTeamProtocol(defaultTeamProtocol); setCollaborationProtocol(defaultCollabProtocol); }}
                >
                  <RotateCcw size={12} />恢复默认规则
                </Button>
              </div>
            </div>
          </details>

          {chosen.length > 1 && (
            <details className="rounded-md border border-[var(--border-subtle)] px-3 py-2 text-xs">
              <summary className="cursor-pointer text-[var(--text-secondary)]">高级协作设置（默认群聊自由接力）</summary>
              <div className="mt-3 space-y-3">
                <Field label="协作模式" htmlFor="discussion-collab-mode">
                  <Select id="discussion-collab-mode" value={collaborationMode} onValueChange={value => setCollaborationMode(value as CollaborationMode)} options={[{ value: "direct", label: "群聊自由接力（推荐，谁被 @ 谁执行）" }, { value: "leader", label: "队长协调（成员完成后自动回默认成员）" }]} />
                </Field>
                <Field label="默认接单成员" htmlFor="discussion-host">
                  <Select id="discussion-host" value={hostKind} onValueChange={value => setHostKind(value as AgentKind)} options={chosen.map(kind => ({ value: kind, label: AGENT_NAMES[kind] }))} />
                </Field>
              </div>
            </details>
          )}

          {previewError && <p role="alert" className="text-xs text-[var(--status-err)]">{previewError}</p>}
          {error && <p role="alert" className="text-xs text-[var(--status-err)]">{error}</p>}
          <Button type="submit" variant="primary" loading={busy} disabled={chosen.length < 1 || !chosen.includes(hostKind)}>创建任务</Button>
        </form>
      </Modal>

      <Modal
        open={!!preview}
        onOpenChange={next => { if (!next) setPreview(null); }}
        title={preview ? `${AGENT_NAMES[preview.kind]} · 完整团队提示词预览` : "完整团队提示词预览"}
        description={preview?.injectionLabel}
      >
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={preview.isNativeSystemPrompt ? "ok" : "warn"}>
                {preview.isNativeSystemPrompt ? "原生 System / Developer 通道" : "Bootstrap Context（非原生 System Prompt）"}
              </Badge>
              <CopyButton value={preview.prompt} label="复制完整提示词" />
            </div>
            <pre
              aria-label="创建前完整提示词预览"
              className="max-h-[60vh] overflow-auto rounded-xl bg-[var(--bg-subtle)] p-3.5 text-xs leading-6 font-mono whitespace-pre-wrap break-words text-[var(--text-primary)]"
            >
              {preview.prompt}
            </pre>
          </div>
        )}
      </Modal>
    </>
  );
}
