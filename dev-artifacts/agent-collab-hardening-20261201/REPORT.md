# Agent 协作权限分级、限制收敛与 CLI 适配加固验证报告

日期：2026-12-01。分支：`dev_agent_collab_hardening_261201`（等待用户确认后合并 `main`）。
规格依据：[20261201-agent-collab-hardening.md](../../specs/20261201-agent-collab-hardening.md)。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| 进程层与 4 家 CLI 适配器 TDD | 43/43 通过（红 8 → 绿 43） | [01-session-red.txt](01-session-red.txt)、[02-session-green.txt](02-session-green.txt) |
| 任务权限模型与同类审批放行 TDD | 9 文件 / 79 测试通过（红 2 → 绿 79） | [03-discussion-red.txt](03-discussion-red.txt)、[04-agents-green.txt](04-agents-green.txt) |
| 全仓类型检查 | 通过 | [05-typecheck.txt](05-typecheck.txt) |
| 全仓构建 | 通过 | [06-build.txt](06-build.txt) |
| Agent 协作浏览器 E2E | 3/3 通过 | [07-browser-agent.txt](07-browser-agent.txt) |
| 全仓 API 测试 | 59 文件 / 172 测试通过 | [08-api-full.txt](08-api-full.txt) |
| 全仓 Playwright 浏览器回归 | 17/17 通过 | [10-browser-full.txt](10-browser-full.txt) |
| 真机 CLI 冒烟（`pi` / `claude` / `antigravity` / `codex`） | `pi`（8.6s）、`claude`（5.2s）、`antigravity`（17.4s）均一次写文件成功；`codex` 正常握手启动并在 4.4s 准确透传上游 `429 Too Many Requests` | [09-live-cli-smoke.txt](09-live-cli-smoke.txt)、[09b-live-claude-smoke.txt](09b-live-claude-smoke.txt)、[09c-live-agy-smoke.txt](09c-live-agy-smoke.txt) |

## 核心改动摘要

1. **任务级 2 档权限模型**：新增数据库迁移 `020-agent-permission-mode.ts`，建任务支持选择「全自动放行（默认，`full_auto`）」或「工作区审批（`workspace_approval`）」，并映射到 4 家 CLI 原生权限参数。
2. **限制收敛与协议容错**：移除默认 `protocolBytes` 累计强杀（改防单行 16 MiB 超大）和 `outputBytes` 强杀；任意 stdout/stderr 均刷新心跳；放宽默认空闲/工具/回合超时并移除默认 30 分钟整任务硬中止；非 JSON stdout 杂音行降级写入诊断日志；Codex 未知 server request 立即回 `-32601`、Pi `extension_ui_request` 立即回 `cancelled: true` 避免死锁。
3. **前端审批与实时控制台升级**：新建任务增加权限模式选择与 Pi 提示；主视图顶部增加跨 Tab 可见的全局待审批横幅，支持展开完整 `detail`、「允许本次 / 本任务允许同类 / 拒绝」以及 Antigravity 原生选项透传；协作主线运行中实时展示流式输出。
