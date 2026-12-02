# Agent 协作删除能力与群聊增量上下文规格

日期：2026-12-02。分支：`dev_agent_group_chat_delete_261202`。

> [!NOTE]
> 本文补充 [Agent 协作权限分级、限制收敛与 CLI 适配加固规格](20261201-agent-collab-hardening.md) 与 [Agent 原生协作、`@` 接力与会话渲染重构规格](20261130-agent-native-mention-collab.md)，新增项目/任务删除能力，并将多 Agent 上下文同步升级为「工作群聊全主线可见 + 游标增量投喂」模型。

## 1. 删除项目（工作区）与删除任务

### 1.1 删除任务：`DELETE /api/agent-discussions/:id`
- 若任务不存在，返回 `404`。
- 若任务当前有活跃运行或挂起审批，先自动拒绝挂起审批、中止子进程并等待任务清理退出，再清理内存事件流（`AgentJournal.clearDiscussion`）及同类工具信任记录。
- 在数据库事务中按依赖顺序删除：`agent_run_events`、`agent_runs`、`agent_assignments`、`agent_messages`、`agent_members`、`agent_discussions`。
- **绝不删除本机项目目录内的业务文件，也不删除各 CLI 自身的原生会话文件**。
- 返回 `200`（`{ deleted: true, id }`）。

### 1.2 删除项目（工作区）：`DELETE /api/agent-workspaces/:id`
- 若工作区不存在，返回 `404`。
- 查出该项目下所有任务，逐一执行与「删除任务」相同的安全中止与清理，最后删除 `agent_workspaces` 记录。
- **绝不删除本机硬盘上的真实文件夹**。
- 返回 `200`（`{ deleted: true, id, deletedDiscussions }`）。

### 1.3 前端交互
- 左侧项目列表：每个项目与每个任务提供清晰的删除按钮（`aria-label` 区分「删除项目 X」与「删除任务 Y」）。
- 点击后弹出 `ConfirmDialog` 二次确认：
  - 删除任务：提示仅删除平台任务记录，不影响本机代码文件；
  - 删除项目：明确提示将同时删除该项目下的 N 条任务记录，不影响本机文件夹。
- 删除当前选中任务或项目后，前端同步清理列表与选中态及 `localStorage` 记忆。

## 2. 工作群聊式「全主线可见 + 游标增量」上下文模型

### 2.1 设计目标
- 协作主线（`agent_messages`）只保存用户消息与每个 Agent 的最终回复（不含思考过程和工具日志），所有成员（包括在单 Agent Tab 中直接发的消息）都进入主线、全员可见。
- 当某位 Agent 被 `@` 唤醒时，像真实工作群聊一样，可以看到截至当前的群聊主线进展，同时通过游标实现原生会话下的**增量同步**。

### 2.2 游标与投喂规则（复用 `agent_members.lastSequence`）
1. **首次唤醒（`!resumed` 或 `member.lastSequence === 0`）**：
   - 投喂：初始化提示词 + 项目目录 + 任务目标/背景 + 协作团队 + **截至当前的全部主线消息**（按 `sequence` 升序，先全量不截断）。
2. **后续唤醒且原生 `resume` 成功（`resumed && member.lastSequence > 0`）**：
   - 仅增量投喂 `message.sequence > member.lastSequence` 且 `message.sender !== kind` 的新增主线消息。
3. **原生 `resume` 失败（`!resumed && member.lastSequence > 0`）**：
   - 自动回退为投喂**截至当前的全部主线消息**，确保不丢失群聊上下文。
4. **防漏消息的游标更新**：
   - 本轮成功完成后，将 `member.lastSequence` 更新为 `Math.max(member.lastSequence, fedMaxSequence)`（`fedMaxSequence` 为本轮实际投喂给该 Agent 的最大消息 `sequence`），避免把运行期间并发到达的新消息误标为已读；若本轮失败则不推进游标。

### 2.3 消息格式与去 `@` 降噪
- 群聊历史消息统一格式：
  - 用户发言：`[用户]: <消息内容>`
  - Agent 发言：`[<agentKind>]: <消息内容>`（如 `[codex]: ...`、`[pi]: ...`）
- **实际发给 Agent 的消息内容去掉 `@agent` 标记**（跳过代码块）：
  - 句首的 `@成员名` 直接剥离（含紧随的逗号/冒号/空白），例如 `@pi 帮我看下` → `帮我看下`；
  - 正文中的 `@成员名` 去掉 `@` 前缀保留成员名，例如 `请 @pi 接手前端` → `请 pi 接手前端`，既避免模型被 `@` 标记干扰或误回显，又保持语义完整；
  - 协作主线数据库仍保留原始文本用于 UI 展示和 `@` 解析。
- **初始化提示词说明**：
  - `defaultMemberPrompt` 明确告知 Agent：当前处于共享工作群聊中，协作主线仅保留各成员最终回复（不含过程），被 `@` 时可看到群聊记录；需要其他成员回答或接力时直接用 `@成员名` 点名。

## 3. 工作区菜单重构与彻底移除任务目标/约束

- **彻底移除 `goal` 与 `background`**：新增数据库迁移 `021-agent-drop-goal-background.ts` 从 `agent_discussions` 表删除 `goal`、`background` 两列，同步清理后端 Schema、路由校验、Prompt 构造与前端类型/详情面板。
- **独立 `AgentWorkspaceSidebar` 组件**：
  - 支持左右双侧面板独立折叠/展开并持久化至 `localStorage`；
  - 顶部内置轻量搜索框，实时筛选项目与任务；
  - 每个项目分组支持独立折叠/展开（记住状态），当前选中项目展示紧凑路径尾段，项目计数与任务相对时间在 hover/focus 时平滑切换为操作图标（零拥挤、零抖动）；
  - 选中任务采用左侧主色指示条 + 圆角卡片高亮，运行中状态带呼吸光晕；底部提供当前项目一键「新建群聊」快捷入口。
- **群聊优先**：前端新建任务默认「群聊自由接力（`direct`）」，协作模式与默认接单成员折叠至「高级协作设置」。

## 4. 实施与 TDD 计划
1. 后端删除任务与删除项目 API + 事务清理 + 运行中安全中止（TDD）；
2. 群聊全量/增量上下文同步 + 去 `@` 格式化 + 初始化提示词更新（TDD）；
3. 前端项目/任务删除按钮与确认弹窗 + Playwright E2E 验证；
4. 全仓测试、类型检查、构建及报告归档至 `dev-artifacts/agent-group-chat-delete-20261202/`。
