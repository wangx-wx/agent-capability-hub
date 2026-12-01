# Agent 协作权限分级、限制收敛与 CLI 适配加固规格

日期：2026-12-01。分支：`dev_agent_collab_hardening_261201`。

> [!NOTE]
> 本文补充并更新 [Agent 原生协作、`@` 接力与会话渲染重构规格](20261130-agent-native-mention-collab.md) 中的权限模型、预算/超时限制与各 CLI 协议适配细节；原有 `@` 接力调度与原生 `.jsonl` 读取策略继续沿用。

## 1. 背景与根因

2026-12-01 真实使用中暴露出三类高频失败原因：
1. **权限与提权适配不全**：
   - Claude Code 缺少 `--permission-prompts host`，`-p` 模式下非编辑工具无法透传前端审批；
   - Codex 只处理 `requestApproval` 且统一回 `{ decision }`，遇到其他 server-initiated request 直接沉默死锁；
   - Antigravity 吞掉了原始 `options` 与 `toolCall` 详情；
   - 前端审批卡片缺少 `detail` 展示、缺少本任务同类自动放行、且只沉在内容底部易被忽略。
2. **平台限制过重且维度错误**：
   - `protocolBytes = 32 MiB` 按整轮累计 stdout 字节强杀进程，长任务运行 10+ 分钟后被误杀；
   - `outputBytes = 256 KiB` 强杀进程；
   - `activityAt` 漏统计大量原生协议事件，导致正常运行的 Agent 满 5 分钟被 `Agent 空闲超时` 误杀；
   - 整任务 30 分钟硬超时与单轮 30 分钟冲突。
3. **控制台协议胶水过脆**：
   - stdout 出现任意一行非 JSON 杂音即判定致命错误杀进程；
   - 4 家 CLI 协议逻辑全混在单一 `session.ts` 回调内；
   - 协作主线运行中不展示实时流式输出。

## 2. 权限分级模型（创建任务时指定）

创建任务时新增任务级字段 `permissionMode`，提供 2 档明确选择（默认 `full_auto`）：

| 档位 | 值 | 定位 | Codex (`0.172+`) | Claude Code (`2.1+`) | Antigravity (`1.5+`) | Pi (`1.7+`) |
|---|---|---|---|---|---|---|
| **全自动放行（默认）** | `full_auto` | 本机信任、少打断的多 Agent 自主接力 | `sandbox: "danger-full-access"` + `approvalPolicy: "never"` | `--permission-mode bypassPermissions --dangerously-skip-permissions` | `agy acp --stdio --dangerously-skip-permissions` | `pi --mode rpc`（原生自主） |
| **工作区审批** | `workspace_approval` | 工作区内常规操作自动执行，越界/高危操作前端审批 | `sandbox: "workspace-write"` + `approvalPolicy: "on-request"` | `--permission-mode acceptEdits --permission-prompts host` | `agy acp --stdio`（透传原始 `options` 与 `toolCall`） | `pi --mode rpc`（UI 提示原生无工具审批拦截） |

### 审批交互增强
- 后端审批请求 `ApprovalRequest` 透传：`id`、`kind`、`tool`、`command`（自动格式化数组命令）、`path`、`detail`、`options`（可选原生选项列表）。
- 前端审批接口支持 `decision: "allow" | "allow_session" | "deny"` 以及可选 `optionId`：
  - `allow`：仅放行本次；
  - `allow_session`：放行本次并在当前任务内记住 `kind + tool`，后续同类请求自动放行；
  - `deny`：拒绝本次请求。
- 前端在主视图顶部增加**全局待审批提醒区**，无论当前停留在「协作主线」还是任一 Agent Tab 都能直接看到并操作，且可展开完整 `detail`。

## 3. 限制收敛与协议容错

1. **移除累计 `protocolBytes` 强杀**：stdout 逐行流式解析，改为仅限制**单行最大长度**（默认 16 MiB），超长单行跳过并写入诊断日志，不杀进程（若调用方显式传入自定义 `protocolBytes` 用于测试则保留兼容）。
2. **移除默认 `outputBytes` 强杀**：仅在调用方显式传入 `outputBytes` 时触发预算限制，默认不因回答长而强杀进程。
3. **心跳刷新与宽松兜底超时**：
   - `JsonProcess` 每次收到任意 stdout/stderr 数据块均触发活跃通知，刷新 `activityAt`；
   - 默认 `idleTimeoutMs` 从 5 分钟放宽至 30 分钟，`toolTimeoutMs` 放宽至 60 分钟，`runTimeoutMs` 放宽至 2 小时；
   - 取消 `Discussions` 默认 30 分钟整任务硬中止（仅在显式配置 `discussionTimeoutMs` 时启用）。
4. **非 JSON 行容错**：stdout 出现非 JSON 杂音行（如插件警告、ANSI 文本）时记录到进程诊断缓冲区并继续读取，不再直接失败退出。
5. **未知服务端请求兜底**：
   - Codex 收到非审批类 server request（带 `id` 和 `method`）立即回 JSON-RPC `-32601` 避免死等；
   - Pi 收到 `extension_ui_request` 立即回 `{ type: "extension_ui_response", id, cancelled: true }` 避免挂起。

## 4. 前端与控制台体验改进

1. 创建任务表单新增「权限模式」选择（默认「全自动放行」），切到「工作区审批」且勾选 Pi 时给出提示。
2. 右侧任务详情面板展示当前任务的真实权限模式（「全自动放行」或「工作区审批」）。
3. 协作主线运行中直接展示当前 Agent 的实时流式输出片段（`member.text`），不再只显示静态「进行中…」。
4. 保留读取各家 CLI 原生 `.jsonl` 文件的既有机制。

## 5. 实施与 TDD 计划

1. 进程层（`process.ts`）与 4 家 CLI 适配器（`session.ts` + `adapters/`）TDD 改造与提交；
2. 数据库迁移 `020-agent-permission-mode.ts`、路由与调度器（`discussions.ts` / `discussion-routes.ts`）TDD 改造与提交；
3. 前端权限配置、顶部全局审批卡片、实时流式主线与 E2E 测试更新与提交；
4. 全量 API/Web 测试、类型检查、构建及常用真实 CLI 冒烟验证，证据归档至 `dev-artifacts/agent-collab-hardening-20261201/`。
