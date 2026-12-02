# Agent 协作删除能力与群聊增量上下文验证报告

日期：2026-12-02。分支：`dev_agent_group_chat_delete_261202`（等待用户确认后合并 `main`）。
规格依据：[20261202-agent-group-chat-and-delete.md](../../specs/20261202-agent-group-chat-and-delete.md)。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| 删除任务与级联删除工作区 TDD | 5/5 通过（红 2 → 绿 5） | [01-delete-red.txt](01-delete-red.txt)、[02-delete-green.txt](02-delete-green.txt) |
| 群聊全量/增量上下文与去 `@` TDD | 9 文件 / 83 测试通过（红 3 → 绿 83） | [03-group-chat-red.txt](03-group-chat-red.txt)、[04-group-chat-green.txt](04-group-chat-green.txt) |
| 全仓类型检查 | 通过 | [05-typecheck.txt](05-typecheck.txt) |
| 全仓构建 | 通过 | [06-build.txt](06-build.txt) |
| Agent 协作浏览器 E2E（含删除任务与项目） | 3/3 通过 | [07-browser-agent.txt](07-browser-agent.txt) |
| 工作区菜单重构与删除 goal/background 全量验证 | API 59 文件 / 177 测试通过，浏览器 E2E 3/3 通过 | [10-api-final.txt](10-api-final.txt)、[11-browser-final.txt](11-browser-final.txt) |
| 全仓 API 测试 | 59 文件 / 176 测试通过 | [08-api-full.txt](08-api-full.txt) |

## 核心改动摘要

1. **删除项目与删除任务**：新增 `DELETE /api/agent-discussions/:id`（运行中自动中止子进程并清理审批/内存日志与关联表）与 `DELETE /api/agent-workspaces/:id`（级联清理项目下任务，不碰本机磁盘目录与文件）；前端项目/任务项新增删除按钮与 `ConfirmDialog` 二次确认。
2. **工作群聊全主线 + 游标增量上下文**：复用 `agent_members.lastSequence` 游标；首次唤醒或 `resume` 失败时投喂截至当前的全部主线消息，原生 `resume` 成功时仅增量投喂 `sequence > lastSequence && sender !== kind` 的未读群聊消息；成功完成后以本轮实际投喂的最大 `sequence` 推进游标防漏消息。
3. **去 `@` 降噪与统一群聊格式**：实际发给 Agent 的群聊记录统一为 `[用户]: ...` / `[agent]: ...`，并剥离正文（代码块外）的 `@agent` 标记；初始化提示词明确说明共享群聊协作机制。
4. **工作区菜单显隐与极简建任务**：左侧项目栏与右侧详情面板均支持折叠/展开与本地记忆，列表项操作按钮悬停/聚焦浮现；新建任务去掉「任务目标」与「背景与约束」，默认「群聊自由接力」并将协作模式折叠进高级选项，无预设目标时隐藏空白说明卡片与冗余开始按钮。
