import { randomUUID } from "node:crypto";
import { Migrator, type Kysely, type MigrationProvider } from "kysely";
import { hashPassword } from "../modules/auth/password.js";
import type { DatabaseSchema } from "./schema.js";
import { initialMigration } from "./migrations/001-initial.js";
import { serviceMigration } from "./migrations/002-services.js";
import { toolMigration } from "./migrations/003-tools.js";
import { auditMigration } from "./migrations/004-audit.js";
import { toolNameMigration } from "./migrations/005-tool-names.js";
import { auditDurationMigration } from "./migrations/006-audit-duration.js";
import { skillSourceMigration } from "./migrations/007-skill-sources.js";
import { skillEntryMigration } from "./migrations/008-skill-entries.js";
import { skillWarningMigration } from "./migrations/009-skill-warnings.js";
import { skillSourceScopeMigration } from "./migrations/010-skill-source-scope.js";
import { skillRefreshErrorMigration } from "./migrations/011-skill-refresh-errors.js";
import { skillMissingReasonMigration } from "./migrations/012-skill-missing-reasons.js";
import { agentWorkspaceMigration } from "./migrations/013-agent-workspaces.js";
import { agentDiscussionMigration } from "./migrations/014-agent-discussions.js";
import { agentTeamMigration } from "./migrations/015-agent-team.js";
import { agentEventMigration } from "./migrations/016-agent-events.js";
import { agentInputMigration } from "./migrations/017-agent-inputs.js";
import { agentDeliveryMigration } from "./migrations/018-agent-delivery.js";
import { agentNativeCollabMigration } from "./migrations/019-agent-native-collab.js";
import { agentPermissionModeMigration } from "./migrations/020-agent-permission-mode.js";
import { agentDropGoalBackgroundMigration } from "./migrations/021-agent-drop-goal-background.js";
import { agentMemberCapabilityTogglesMigration } from "./migrations/022-agent-member-capability-toggles.js";

const migrationProvider: MigrationProvider = {
  getMigrations: async () => ({
    "001_initial": initialMigration,
    "002_services": serviceMigration,
    "003_tools": toolMigration,
    "004_audit": auditMigration,
    "005_tool_names": toolNameMigration,
    "006_audit_duration": auditDurationMigration,
    "007_skill_sources": skillSourceMigration,
    "008_skill_entries": skillEntryMigration,
    "009_skill_warnings": skillWarningMigration,
    "010_skill_source_scope": skillSourceScopeMigration,
    "011_skill_refresh_errors": skillRefreshErrorMigration,
    "012_skill_missing_reasons": skillMissingReasonMigration,
    "013_agent_workspaces": agentWorkspaceMigration,
    "014_agent_discussions": agentDiscussionMigration,
    "015_agent_team": agentTeamMigration,
    "016_agent_events": agentEventMigration,
    "017_agent_inputs": agentInputMigration,
    "018_agent_delivery": agentDeliveryMigration,
    "019_agent_native_collab": agentNativeCollabMigration,
    "020_agent_permission_mode": agentPermissionModeMigration,
    "021_agent_drop_goal_background": agentDropGoalBackgroundMigration,
    "022_agent_member_capability_toggles": agentMemberCapabilityTogglesMigration,
  }),
};

export interface InitialAdminCredentials {
  adminUsername?: string;
  adminPassword?: string;
}

export async function initializeDatabase(
  database: Kysely<DatabaseSchema>,
  credentials: InitialAdminCredentials = {
    adminUsername: process.env.ADMIN_USERNAME,
    adminPassword: process.env.ADMIN_PASSWORD,
  },
) {
  const migrator = new Migrator({ db: database, provider: migrationProvider });
  const migration = await migrator.migrateToLatest();
  if (migration.error) throw migration.error;
  await database.updateTable("agent_discussions").set({ status: "interrupted", error: "应用重启，未完成回合已中断，请重试" }).where("status", "in", ["running", "paused", "waiting_approval"]).execute();
  await database.updateTable("agent_members").set({ status: "stopped" }).where("status", "in", ["starting", "running", "ready", "waiting_approval"]).execute();
  await database.updateTable("agent_runs").set({ status: "interrupted", error: "应用重启，运行已中断" }).where("status", "=", "running").execute();
  await database.updateTable("agent_assignments").set({ status: "interrupted" }).where("status", "=", "running").execute();
  await database.updateTable("audit").set({ status: "unknown" }).where("status", "=", "running").execute();

  const admin = await database.selectFrom("users").select("id").where("isAdmin", "=", 1).executeTakeFirst();
  if (admin) return;

  if (!credentials.adminUsername || !credentials.adminPassword) {
    throw new Error("ADMIN_USERNAME and ADMIN_PASSWORD are required to initialize the administrator");
  }

  const now = new Date().toISOString();
  const adminRoleId = randomUUID();
  const adminUserId = randomUUID();
  await database.transaction().execute(async (transaction) => {
    await transaction
      .insertInto("roles")
      .values({ id: adminRoleId, name: "Administrator", isAdmin: 1, createdAt: now })
      .execute();
    await transaction
      .insertInto("users")
      .values({
        id: adminUserId,
        username: credentials.adminUsername!,
        passwordHash: hashPassword(credentials.adminPassword!),
        isAdmin: 1,
        active: 1,
        createdAt: now,
      })
      .execute();
    await transaction.insertInto("user_roles").values({ userId: adminUserId, roleId: adminRoleId }).execute();
    await seedDemoResources(transaction);
  });
}

async function seedDemoResources(database: Kysely<DatabaseSchema>) {
  const serviceId = randomUUID();
  const toolId = randomUUID();
  const publicSkillId = randomUUID();
  const privateSkillId = randomUUID();
  await database
    .insertInto("resources")
    .values([
      { id: serviceId, type: "service", visibility: "restricted", parentId: null, name: "Demo MCP Service", description: "示例 MCP 服务目录" },
      { id: toolId, type: "tool", visibility: "restricted", parentId: serviceId, name: "demo_lookup", description: "示例工具占位，不提供调用" },
      { id: publicSkillId, type: "skill", visibility: "public", parentId: null, name: "Public Demo Skill", description: "公共 Skills 示例" },
      { id: privateSkillId, type: "skill", visibility: "restricted", parentId: null, name: "Private Demo Skill", description: "角色授权 Skills 示例" },
    ])
    .execute();
}
