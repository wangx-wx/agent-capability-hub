# Agent Team Identity & Collaboration Prompt V1 规格

日期：2026-12-02。分支：`dev_agent_group_chat_delete_261202`。

> [!NOTE]
> 本文在保持现有 `Discussions` 调度核心、SQLite 表结构、`lastSequence` 群聊增量机制与权限模式不变的前提下，为 4 家 CLI Agent 建立统一的团队身份、协作协议、原生提示词注入适配与 Prompt 预览能力。

## 1. 核心设计原则

1. **CLI 决定工具，岗位决定工作**：Claude Code、Codex、Antigravity、Pi 均不固定绑定特定岗位，默认均为「通用软件工程师」；岗位、专业能力、工作职责由用户建群聊时配置（可套用推荐岗位模板或自定义），不限制 Agent 的实际工具与工程能力。
2. **团队员工与自由协作**：Agent 是当前群聊中的正式团队员工，可根据任务自主决定独立完成、请教意见、委派子任务、交接或多次邀请其他已加入成员。
3. **严格群成员边界**：仅可 `@` 当前群聊实际成员清单中的成员，严禁臆造群外员工；单人群聊时明确告知无其他协作者。
4. **高质量 `@` 交接**：每次 `@` 同事必须包含：工作背景、具体任务、已有成果、参考资料、验收标准。
5. **附加式自定义提示词**：`member.prompt` 仅作为额外工作要求追加在团队基础协议之后，不允许覆盖核心协议；前端创建群聊时默认留空。

## 2. 四段式统一 Prompt Builder（`team-prompt.ts`）

`buildTeamPrompt()` 统一输出结构化分段与完整文本，供**实际运行注入**与 **Prompt 预览接口**共同调用：
1. **Team Protocol**：团队员工定位、平台按需唤醒机制说明（需同事参与时必须明确 `@成员名`）、严禁臆造群外成员。
2. **Collaboration Protocol**：自由协作方式 + 5 要素 `@` 交接质量标准。
3. **Agent Identity**：当前员工唯一名称（`@kind`）、CLI 工具、岗位、专业能力、工作职责。
4. **Team Context**：当前项目目录、任务名称、当前群聊实际加入的成员清单（动态读取最新成员，支持成员变更实时更新；单人时明确无其他协作者）。
5. **Additional Instructions（可选）**：当 `member.prompt` 非空时追加在末尾。

## 3. 4 家 CLI 提示词注入适配

| Agent | 注入模式（`injectionMode`） | 是否原生 System Prompt | 新建 Session 机制 | Resume 机制 | 防重复注入 |
|---|---|---|---|---|---|
| **Claude Code** | `native_append_system_prompt` | 是 | `--append-system-prompt <prompt> --system-prompt-snapshot off` | 同参数启动 `--resume`，成员变更时自动刷新 | 仅作为系统提示词传入，不混入 user 消息 |
| **Codex** | `native_developer_instructions` | 是（Developer 层） | `thread/start` 传入 `developerInstructions` | `thread/resume` 传入 `developerInstructions` | 仅走 thread 参数，不混入 turn input |
| **Pi** | `native_append_system_prompt` | 是 | `--append-system-prompt <prompt>` | `--session-id` 恢复时同参数传入 | 仅走 CLI 参数，不混入 prompt 消息 |
| **Antigravity** | `bootstrap_context` | **否（明确标记为 Bootstrap Context）** | `!resumed` 时由 Adapter 在首条 `session/prompt` 前置 `<team_bootstrap_context>` | `session/load` 成功时不重复注入；失败回退 `session/new` 时自动重注 | 会话内 `bootstrapInjected` 标志确保只注入一次 |

## 4. Prompt 预览与任务级规则编辑

- 后端新增只读默认模板与实时预览接口：
  - `GET /api/agent-discussions/prompt-defaults`：返回默认 `Team Protocol`、`Collaboration Protocol` 与推荐岗位模板；
  - `POST /api/agent-discussions/prompt-preview`：创建任务前按表单实时内容调用同一 `buildTeamPrompt()` 预览完整提示词；
  - `GET /api/agent-discussions/:id/agents/:kind/prompt`：任务创建后查看每个成员实际注入的完整提示词。
- 创建任务支持任务级覆写 `teamProtocol` / `collaborationProtocol`（不改全局配置、不改 SQLite 表结构，仅对当前任务生效）。
- 前端新建任务弹窗（`AgentCreateTaskModal`）：默认岗位为「通用软件工程师」并支持推荐岗位模板，自定义提示词默认留空，可展开编辑当前任务的团队/协作规则（带「恢复默认规则」），且每个已选 Agent 均可实时预览完整提示词。
- 前端右侧 `AgentTaskInspector`：每个成员提供「预览完整提示词」弹窗，展示与实际注入 100% 一致的完整提示词及注入方式标识。
