# 20261206 - 群聊成员级自有 Skills / MCP 总开关

## 背景与目标

在新建群聊（任务）时，允许用户按参与 Agent 单独控制本次任务是否加载该 Agent 本机自有配置的 **Skills** 和 **MCP**，而不修改任何本机全局配置文件，保证并发任务之间的隔离性。

- 不接入平台级 Skills / MCP Hub，仅控制各 CLI 自有配置的加载开关。
- 粒度为每个成员两个布尔总开关：`enableSkills`（默认 `true`）、`enableMcp`（默认 `true`）。

## 各 Agent 原生实现策略

| Agent | `enableMcp: false` | `enableSkills: false` |
|---|---|---|
| **Pi** (`pi --mode rpc`) | CLI 追加 `--no-mcp` | CLI 追加 `--no-skills` |
| **Claude Code** (`claude -p`) | CLI 追加 `--strict-mcp-config`（不传 `--mcp-config` 即忽略所有默认 MCP） | CLI 追加 `--disable-slash-commands` |
| **Codex** (`codex app-server`) | 会话启动前调 RPC `config/read` 获取 `mcp_servers` 键名，在 `thread/start` / `thread/resume` 的 `config` 中全部设为 `mcp_servers.<name>.enabled = false` | 会话启动前调 RPC `skills/list`（传 `cwds: [cwd]`）获取当前可见 skill 路径，在 `thread/start` / `thread/resume` 的 `config` 中传入 `skills.config: [{ path, enabled: false }, ...]` |
| **Antigravity** (`agy acp --stdio`) | `session/new` / `session/load` 保持 `mcpServers: []`；因 `agy acp` 无独立关闭全局 `mcp_config.json` 的参数，UI 提示该限制 | CLI 追加 `--include-default-customizations=false` |

## 数据模型与接口变更

1. **数据库迁移 `022-agent-member-capability-toggles.ts`**：
   - `agent_members` 新增两列：`enableMcp`（`integer`, `notNull`, default `1`）、`enableSkills`（`integer`, `notNull`, default `1`）。
2. **API 变更**：
   - `POST /api/agent-discussions`：`participants[i]` 支持可选布尔字段 `enableMcp`、`enableSkills`（默认 `true`）；传入非布尔值时返回 `400`。
   - `GET /api/agent-discussions/:id`（及创建响应）：`members[i]` 返回规范化的布尔值 `enableMcp`、`enableSkills`。
3. **前端 UI 变更**：
   - `AgentCreateTaskModal`：每个已选中的 Agent 卡片内提供「加载自有 Skills」「加载自有 MCP」两个复选框（默认勾选）；若为 Antigravity 且仅关闭 MCP，展示提示说明。
   - `AgentTaskInspector`：在右侧参与成员卡片中，若成员禁用了自有 Skills 或 MCP，展示对应状态标签（`已禁用 Skills` / `已禁用 MCP`）。
