# Agent 原生协作、`@` 接力与会话渲染重构规格

日期：2026-11-30。状态：**已实现并完成验证（等待确认合并）**。分支：继续在 `dev_agent_workspace_261129` 完成。验证报告见 [REPORT.md](../dev-artifacts/agent-native-collab-20261130/REPORT.md)。

> [!NOTE]
> 本文取代 [Agent 小组技术规格](20261129-agent-team-architecture.md) 中的 `agent-team/v1` 强 JSON 动作协议、`readonly / workspace_write` 权限二分、`agent_run_events` 过程落库及「禁止主持人自执行」规则；并更新 [Agent 项目工作台规格](20261129-agent-project-workbench.md) 中的会话渲染与存储策略。旧规格保留原文用于追溯。

## 1. 背景与设计原则

2026-11-30 实际使用中暴露出四类体验与稳定性问题：
1. 强约束 JSON 协议与硬编码纠错话术带偏模型（主持人给自身派工报错 → 误导成“评审不存在的初稿” → 成员越界全盘扫描）；
2. `readonly / workspace_write` 人为二分及 `--tools` / `--no-mcp` / `--no-extensions` 参数阉割了 CLI 原生能力，且遇到原生权限请求时直接报错中断；
3. 每个 token delta 都落入 SQLite `agent_run_events`，单轮产生数千条记录撑大 WAL；
4. 前端 [AgentTranscript.tsx](../apps/web/src/components/AgentTranscript.tsx) 将思考与工具调用全部默认展开、输入直接暴露协议 JSON，阅读体验极差。

本轮重构遵循 5 条核心原则：
- **极简提示词**：废除强制顶层 JSON 动作输出，只给最轻的协作说明；且**创建任务时每个 Agent 的协作提示词可编辑**。
- **回归原生能力**：去掉对各 CLI 工具、MCP、扩展的额外阉割，使用原生会话与原生能力。
- **贴合原生权限模型**：不再区分“只读讨论 vs 可写实施”；每个任务在当前工作区内默认拥有完整权限，工作区外部或高危操作通过 Agent 原生权限协议透传给用户审批，不额外发明黑盒权限拦截。
- **`@` 接力 + 分组/自执行**：支持单 Agent 直接执行，也支持多 Agent 协作；主持人既可以自己完成，也可以 `@成员` 接力完成。
- **过程不落库（方案 A）**：SQLite 只存项目、任务、成员提示词、`sessionId` 映射与「协作主线」最终结果；细粒度过程日志不再写 SQLite，运行中走内存 SSE，单 Agent 历史直接读原生会话文件。

---

## 2. 协作模式与 `@` 接力机制

### 2.1 任务配置与协作模式
创建任务时允许选择 **1–4 位不同 Agent**（原限制 2–4 位放宽为 1–4 位），并指定 1 位默认先接单的主理人（`hostKind`）：
- **协作模式（`collaborationMode`）**：
  - `leader`（默认，队长协调）：任务先交给主理人；主理人可直接完成任务（不 `@` 任何人即结束本轮），也可 `@成员` 委派子任务；成员回复且未 `@` 他人时，自动回到主理人判断是否继续或汇总收尾。
  - `direct`（自由接力）：谁被 `@` 谁执行；成员完成后可直接 `@` 下一位成员接力，不再强制绕回主理人；无人被 `@` 时本轮自然结束，等待用户操作。
- **每成员可编辑协作提示词**：
  - 建任务时系统为每个选中 Agent 预填一份极简默认协作提示词（包含角色定位、`@成员` 接力约定及“建议同一时间只 `@` 一位成员”），用户可展开直接修改或清空。
  - 持久化在 `agent_members.prompt` 中，并在发送给该 Agent 时原样注入（不再附带 `agent-team/v1` JSON 协议与硬编码纠错话术）。

### 2.2 `@` 解析与串行兜底
- **识别标识**：`@codex`、`@claude`、`@pi`、`@antigravity`（不区分大小写，限定为本任务已选成员）。
- **防误触发解析**：
  1. 解析前先剥离 Markdown 围栏代码块（`` ```...``` ``）与行内代码（`` `...` ``）；
  2. 要求 `@` 位于行首、空白字符或中文标点之后（排除邮箱、`@media` 等）；
  3. 自动忽略 `@自己`（防止自触发）与未加入本任务的 Agent。
- **串行兜底**：
  - 默认协作提示词引导「一次建议只 `@` 一位成员」；
  - 若模型一次回复中仍 `@` 了多位不同成员，后端按出现顺序去重并**排队串行执行**，确保同一工作目录内不存在多 Agent 并发写文件冲突。

### 2.3 上下文隔离与增量投喂
- **只投喂最终结果，绝不投喂思考过程（`thinking`）和工具原始日志**。
- **优先原生 `resume`**：
  - **首次唤醒**（无 `sessionId`）：投喂「该 Agent 的协作提示词 + 项目路径 + 任务目标/背景 + 成员列表 + 触发消息（用户消息或 `@` 它的那条最终回复）」。
  - **后续唤醒**（`resume` 成功）：**仅增量投喂**上次运行之后的新增「用户消息」与「`@` 它的那条最终回复」，不把其他 Agent 之间无关的对话塞进它的上下文。
  - **降级兜底**：若原生 `resume` 失败不得不开新会话，自动补喂「协作提示词 + 任务目标 + 协作主线最近 N 条最终消息」以恢复上下文。

### 2.4 自动接力上限与人工介入
- 单次用户触发（点击开始、发送消息、点击继续）后，系统最多自动接力 **6 步**（每次 Agent 运行计 1 步）。
- 达到 6 步且仍有待触发的 `@` 时，自动暂停并置任务状态为 `waiting_continue`（或 `paused` 并带原因 `relay_limit`），前端提示「已达到本轮自动接力上限（6 步）」，提供 **「继续（再跑 6 步）」** 按钮。
- 用户随时可在输入框直接发送消息（支持 `@成员` 定向唤醒，未 `@` 时在单 Agent 视图发给当前选中 Agent、在协作主线发给主理人），并自动重置本轮接力计数。

---

## 3. 原生能力与原生权限审批

### 3.1 清理额外限制，恢复各 CLI 原生能力
去掉 [session.ts](../apps/api/src/modules/agents/session.ts) 中的 `readonly / workspace_write` 权限二分以及工具/MCP/扩展阉割参数：

| Agent | 启动方式（恢复原生） | 工作区内全权限 & 工作区外审批机制 |
|---|---|---|
| **Codex** | `codex app-server --listen stdio://`，保留本机 MCP/配置 | `sandbox: "workspace-write"` + `approvalPolicy: "on-request"`；监听原生审批 RPC 请求并透传前端 |
| **Claude Code** | `claude -p --input-format stream-json --output-format stream-json --verbose`（去掉 `--tools` 白名单和空 `--mcp-config`） | 使用原生 `acceptEdits` 权限模式；收到 `control_request (can_use_tool)` 时透传前端审批，不再强杀 |
| **Antigravity** | `agy acp --stdio` | 使用原生工作区可写模式（`auto` / `edit` 等）；收到 `session/request_permission` 时透传前端审批，不再自动回 `cancelled` 报错 |
| **Pi** | `pi --mode rpc --session-id <id>`（去掉 `--tools`、`--no-extensions`、`--no-mcp`） | **沿用 Pi 原生行为**：Pi RPC 不内置工作区外交互审批协议，平台不额外叠加黑盒拦截 |

### 3.2 原生审批透传闭环
1. 任一支持审批的 CLI（Codex / Claude / Antigravity）在运行中发出原生权限请求时：
   - 后端创建一条内存审批单（`approvalId`、`discussionId`、`runId`、`kind`、请求的命令/工具/路径摘要、原始选项），**挂起对该 CLI RPC 的回复**；
   - **暂停该 Run 的空闲超时计时**（避免用户思考审批期间误判 `Agent 空闲超时`）；
   - 通过内存 SSE 推送 `approval_required` 事件，任务/成员状态展示为「等待审批」。
2. 前端在「协作主线」与对应「Agent 原生记录」中同步渲染内联审批卡片（显示 Agent、工具/命令/路径及「允许 / 拒绝」按钮）。
3. 用户点击后调用 `POST /api/agent-discussions/:id/approvals/:approvalId`（`{ decision: "allow" | "deny" }`），后端按对应 CLI 的原生协议回传决策并恢复超时计时，进程继续运行。
4. 若用户取消/暂停任务，挂起的审批自动按拒绝/中止处理并释放进程。

### 3.3 Codex 超时与可观测性加固
- 保留子进程 stderr 尾部缓存（如 4 KiB），进程异常退出或超时时随错误返回，不再只报孤立的 `Agent 空闲超时`；
- 区分“等待审批（不计空闲超时）”、“工具执行中”与“纯静音超时”，便于排查真实卡点。

---

## 4. 存储与实时流设计（方案 A：过程不落库）

### 4.1 SQLite 保留内容（极轻量）
继续复用现有数据库，不新增重型表，仅做最小增量迁移：
- `agent_workspaces`：项目名称与本机目录路径（不变）。
- `agent_discussions`：新增 `collaborationMode`（`leader` | `direct`，默认 `leader`）、`relayCount`（当前轮已接力步数，默认 `0`）；原有 `mode` 列保留以兼容历史记录，不再用于限制权限。
- `agent_members`：新增 `prompt`（可编辑协作提示词，默认空字符串）；继续保存 `sessionId`、`status`、`error`。
- `agent_messages`：**协作主线的唯一数据源**，只保存：
  - 用户发送的消息（`sender = "user"`，`recipient` 可选）；
  - 每个 Agent 思考/执行完成后的**最后一次最终输出**（`sender = kind`，附带解析出的 `@` 列表 `mentions` 或从正文解析）。
- `agent_runs`：精简为极轻的运行索引（`id`、`discussionId`、`kind`、`status`、`sessionId`、`error`、`startedAt`、`completedAt`），**不再写入冗长的 `partialText`、`changes` 和整段冗余协议 `prompt`**。

### 4.2 彻底停写 `agent_run_events`
- 平台**不再**把 `thinking`、`text` delta、`tool_call`、`tool_result` 写入 SQLite `agent_run_events` 表（历史表保留只读兼容，不破坏已有数据库，新运行写入量为 0）。
- **运行中实时展示**：后端为正在运行的 Run 维护一个有界内存缓冲（合并连续的 `thinking` / `text` 碎片，避免千条碎片事件），通过 SSE 实时推送增量；
- **历史查看与刷新**：单 Agent 视图直接通过现有原生读取器读取本机原生会话文件（`~/.codex`、`~/.claude`、`~/.pi`、`~/.gemini/antigravity-cli`）；若原生文件尚未落盘或缺失，则回退展示内存实时缓冲或 `agent_messages` 中的最终回复并标明来源。

---

## 5. 前端交互与原生会话渲染重构

### 5.1 创建任务表单
- 去掉「讨论模式（只读）/ 实施模式（可写）」权限切换；
- 参与者支持选 **1–4 位 Agent**（单选时自动隐藏多余的队长/接力配置）；
- 多 Agent 时提供协作模式切换：**「队长协调（默认）」/「自由接力」**；
- 每个已选 Agent 下方提供可折叠的 **「协作提示词」** 文本框（预填极简默认提示词，可直接编辑）。

### 5.2 右侧双视角布局
右侧工作区顶部提供清晰 Tab 切换：
1. **「协作主线」（默认）**：
   - 群聊式时间线，只展示「用户消息 + 各 Agent 执行完成后的最终结果 + `@` 点名标签 + 待审批卡片 + 接力上限继续条」；
   - 顶部或成员条实时显示当前正在运行的 Agent 状态（如 `Pi 执行中…` / `Codex 等待审批`）。
2. **「单 Agent 原生记录」（Codex / Claude / Pi / Antigravity）**：
   - 彻底重构 [AgentTranscript.tsx](../apps/web/src/components/AgentTranscript.tsx)（参考 Multica 的时间线聚合思路）：
     - **碎片合并**：相邻 `thinking` / `text` 自动合并为整段；
     - **回合分组（Turn）**：每轮展示可读的触发消息（隐藏/次级折叠冗长上下文）→ 过程折叠区 → 主回答 Markdown；
     - **默认折叠与工具配对**：
       - `thinking` 默认**折叠**，单行显示 `思考过程 · N 字`；
       - `tool_call` 与 `tool_result` 按 `callId` 配对合并为**单行紧凑卡片**（如 `✓ bash · ls -la`、`✓ read · index.html`），默认折叠，展开后输出区限高滚动（如 `max-h-72 overflow-auto`）；
       - 连续 2 次以上工具调用自动归拢为「执行了 N 项操作」折叠组；
     - **修正 Diff 高亮**：仅对明确的编辑/patch/diff 工具输出做 `+`/`-` 红绿着色，不再对普通终端输出误判；
     - **视图开关**：顶部提供「精简模式（默认）/ 展开全部过程」一键切换；
     - **内联审批卡片**：该 Agent 触发的原生审批直接显示在会话流底部。
3. **输入框 `@` 补全**：输入 `@` 弹出当前任务成员菜单，选中即可在主线或当前视图里定向唤醒。

---

## 6. 实施与 TDD 验证计划（审阅通过后执行）

继续在 `dev_agent_workspace_261129` 分支，按小步 TDD 拆分为 4 个阶段，每阶段完成即提交：

1. **阶段 1：原生能力恢复 + 原生审批通道 + Codex 诊断**
   - 公共边界测试：受控 CLI 夹具验证 Codex / Claude / Antigravity 原生权限请求挂起、暂停空闲超时、前端提交允许/拒绝后恢复执行，以及 Pi 原生参数无阉割与 stderr 超时诊断。
2. **阶段 2：`@` 调度器 + 增量上下文 + 方案 A 轻存储**
   - 公共边界测试（真实 SQLite）：验证 1–4 成员建任务与可编辑提示词、`@` 解析（跳过代码块/防自触发/多 `@` 串行）、`leader` 与 `direct` 模式、优先 `resume` 增量投喂（不含 `thinking`）、6 步接力暂停与继续、以及 `agent_run_events` 零写入。
3. **阶段 3：双视角界面 + `AgentTranscript` 渲染重构 + `@` 补全与审批 UI**
   - 浏览器 E2E 测试（Playwright）：覆盖创建任务编辑提示词、协作主线与单 Agent 双视角切换、原生记录折叠与工具配对、审批卡片点击放行、6 步上限点击继续、`@` 补全与刷新恢复。
4. **阶段 4：全仓回归与真实 CLI 冒烟验证**
   - 跑通全量 API 测试、浏览器测试、类型检查、构建，并在隔离目录用真实 CLI 验证一次「鳄鱼骑自行车」类多 Agent `@` 协作与原生会话渲染截图，证据归档到 `dev-artifacts/`，完成后等待你确认再合并 `main`。

## 7. 2026-12-03 原生图片内容补充

本机原生 Pi 与 Claude Code 会话核查发现，工具结果包含图片内容块，而原解析器只提取文本，导致图片在 API 层被丢弃。当前解析补充以下规则：

- Pi `toolResult.content[]` 的 `image`（`mimeType` + base64 `data`）和 Claude Code `tool_result.content[]` 的 `image`（`source.media_type` + base64 `source.data`）转成独立图片记录，并保留对应 `callId`。
- 支持 PNG、JPEG、GIF、WebP，单图片 base64 上限 600 KB；前端在对应工具结果中显示图片预览。
- 图片记录作为原生会话历史的一部分，仍只读本地会话文件，不写数据库。
