# Agent 原生协作、`@` 接力与会话渲染重构验证报告

日期：2026-11-30。分支：`dev_agent_workspace_261129`（尚未合并 `main`，未推送）。
规格依据：[20261130-agent-native-mention-collab.md](../../specs/20261130-agent-native-mention-collab.md)。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| 原生 CLI 能力与审批 TDD | 35/35 通过（红→绿） | [01-session-red.txt](01-session-red.txt)、[02-session-green.txt](02-session-green.txt) |
| `@` 接力调度与零事件落库 TDD | 6/6 通过（红→绿） | [03-mention-red.txt](03-mention-red.txt)、[04-mention-green.txt](04-mention-green.txt) |
| Agent 后端全套测试 | 9 文件 / 69 测试通过 | [06-agents-suite-green.txt](06-agents-suite-green.txt) |
| 全仓 API 测试 | 59 文件 / 162 测试通过 | [10-api-final.txt](10-api-final.txt) |
| 全仓类型检查 | 通过 | [08-typecheck-final.txt](08-typecheck-final.txt) |
| 全仓构建 | 通过（存在普通资源包大小告警） | [09-build-final.txt](09-build-final.txt) |
| Agent 协作浏览器 E2E | 3/3 通过 | [07-browser-agent.txt](07-browser-agent.txt)、`timeline-desktop.png`、`transcript-mobile.png` |
| 全仓浏览器回归 | 17/17 通过（`ui-layout-refresh` 首次因异步选项时序失败，复测 2.7s 通过） | [11-browser-final.txt](11-browser-final.txt) |

## 核心交付摘要

1. **恢复 CLI 原生能力与原生权限审批**：移除 `--tools`、`--no-mcp`、`--no-extensions`、`--strict-mcp-config` 等额外阉割参数；Codex / Claude / Antigravity 原生审批请求挂起进程并暂停空闲超时计时，透传至前端由用户允许/拒绝；超时错误附带 stderr 尾部诊断。
2. **`@` 接力调度与方案 A 轻存储**：废除 `agent-team/v1` 强 JSON 动作协议；支持 1–4 位 Agent、队长协调 / 自由接力、每成员可编辑协作提示词、`@` 解析（跳过代码块、忽略自提及、多 `@` 串行兜底）、优先 `resume` 增量投喂（仅用户消息与 `@` 最终结果，不含思考过程）、6 步接力上限暂停与继续；`agent_run_events` 零写入，运行中走内存 SSE。
3. **双视角前端与 `AgentTranscript` 重构**：右侧拆分为「协作主线（群聊最终结果）」与「单 Agent 原生记录」双视角；原生记录支持相邻碎片合并、思考与工具调用默认折叠配对、批量操作归拢、修正 diff 着色、顶部展开/收起切换、内联审批卡片及输入框 `@` 自动补全。
