import type { Generated } from "kysely";

interface UserTable {
  id: string;
  username: string;
  passwordHash: string;
  isAdmin: number;
  active: number;
  createdAt: string;
}

interface RoleTable {
  id: string;
  name: string;
  isAdmin: number;
  createdAt: string;
}

interface UserRoleTable {
  userId: string;
  roleId: string;
}

interface ResourceTable {
  id: string;
  type: "service" | "tool" | "skill";
  visibility: "public" | "restricted";
  parentId: string | null;
  name: string;
  description: string;
}

interface RoleResourceTable {
  roleId: string;
  resourceId: string;
}

interface ApiKeyTable {
  id: string;
  userId: string;
  name: string;
  value: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface SessionTable {
  id: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface DatabaseSchema {
  agent_workspaces: { id: string; name: string; path: string; createdAt: string };
  agent_discussions: AgentDiscussionTable;
  agent_members: AgentMemberTable;
  agent_messages: AgentMessageTable;
  agent_assignments: AgentAssignmentTable;
  agent_runs: AgentRunTable;
  agent_run_events: { sequence: Generated<number>; discussionId: string; runId: string | null; type: string; data: string; createdAt: string };
  users: UserTable;
  roles: RoleTable;
  user_roles: UserRoleTable;
  resources: ResourceTable;
  role_resources: RoleResourceTable;
  api_keys: ApiKeyTable;
  sessions: SessionTable;
  services: ServiceTable;
  tools: ToolTable;
  audit: AuditTable;
  skill_sources: SkillSourceTable;
  skill_entries: SkillEntryTable;
}

export interface SkillSourceTable {
  id: string;
  url: string;
  status: string;
  commitSha: string | null;
  parsedAt: string | null;
  warnings: Generated<string>;
  ref: Generated<string | null>;
  subpath: Generated<string | null>;
  error: Generated<string | null>;
  errorCode: Generated<string | null>;
  lastAttemptAt: Generated<string | null>;
}

export interface AgentDiscussionTable {
  id: string; workspaceId: string; title: string;
  hostKind: Generated<string>; mode: Generated<string>;
  permissionMode: Generated<string>;
  collaborationMode: Generated<string>; relayCount: Generated<number>;
  status: string; stage: Generated<number>; result: string | null; error: string | null; createdAt: string; updatedAt: string;
}
export interface AgentAssignmentTable {
  id: string; discussionId: string; round: number; agent: string; task: string; plan: string; mode: string; status: string; createdAt: string;
}
export interface AgentRunTable {
  id: string; sequence: Generated<number>; discussionId: string; assignmentId: string | null; kind: string; role: string; mode: string;
  status: string; prompt: string; output: string | null; action: string | null; sessionId: string | null; error: string | null;
  partialText: Generated<string>;
  changes: Generated<string | null>;
  startedAt: string; completedAt: string | null;
}
export interface AgentMemberTable {
  id: string; discussionId: string; kind: string; role: string; prompt: Generated<string>; position: number;
  sessionId: string | null; status: string; error: string | null; lastSequence: Generated<number>;
  enableMcp: Generated<number>; enableSkills: Generated<number>;
}
export interface AgentMessageTable {
  id: string; sequence: Generated<number>; discussionId: string; stage: number; sender: string; text: string; replyTo: string; createdAt: string;
  recipient: Generated<string | null>; inputStatus: Generated<string | null>;
  deliveryRunId: Generated<string | null>;
}

export interface SkillEntryTable {
  id: string;
  sourceId: string;
  repoRelativeDir: string;
  published: number;
  missing: number;
  missingReason: Generated<string | null>;
}

export interface ServiceTable {
  id: string;
  kind: "mcp" | "rest";
  namespace: string;
  url: string;
  transport: "http" | "sse";
  headers: string;
  timeoutSeconds: number;
  enabled: number;
}

export interface ToolTable {
  id: string;
  serviceId: string;
  originalName: string;
  definition: string;
}

export interface AuditTable {
  id: string;
  userId: string;
  username: string;
  keyId: string | null;
  serviceId: string | null;
  serviceName: string | null;
  toolId: string | null;
  toolName: string;
  createdAt: string;
  status: "running" | "succeeded" | "failed" | "unknown";
  durationMs: number | null;
  clientName: string | null;
  clientVersion: string | null;
}
