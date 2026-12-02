# Agent Team Identity & Collaboration Prompt V1 验证报告

日期：2026-12-02。分支：`dev_agent_group_chat_delete_261202`。
规格依据：[20261202-agent-team-identity-prompt-v1.md](../../specs/20261202-agent-team-identity-prompt-v1.md)。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| TeamPromptBuilder & 4 CLI 注入 TDD（红 → 绿） | 10 文件 / 93 测试通过 | [01-team-prompt-red.txt](01-team-prompt-red.txt)、[02-team-prompt-green.txt](02-team-prompt-green.txt) |
| 全仓类型检查 | 通过 | [03-typecheck.txt](03-typecheck.txt) |
| 全仓构建 | 通过 | [04-build.txt](04-build.txt) |
| 全仓 API 测试 | 60 文件 / 186 测试通过 | [05-api-full.txt](05-api-full.txt) |
| Agent 协作与 Prompt 预览浏览器 E2E | 3/3 通过 | [06-browser-agent.txt](06-browser-agent.txt) |
| 任务级协议编辑与创建前实时预览复测 | API 10 文件 / 94 测试通过，浏览器 E2E 3/3 通过 | [07-task-level-preview-verify.txt](07-task-level-preview-verify.txt) |

## 核心交付摘要

1. **统一四段式 `TeamPromptBuilder`**（`apps/api/src/modules/agents/team-prompt.ts`）：输出 `Team Protocol`、`Collaboration Protocol`、`Agent Identity`、`Team Context` 及可选附加 `Additional Instructions`；四家 CLI 默认均为「通用软件工程师」，不固定绑定岗位，支持推荐岗位模板与自由填写。
2. **4 家 CLI 原生/适配注入**：Claude Code（`--append-system-prompt` + `--system-prompt-snapshot off`）、Codex（`thread/start` & `thread/resume` 的 `developerInstructions`）、Pi（`--append-system-prompt`）、Antigravity（明确标记 `bootstrap_context` 首轮前置注入，单次防重复，不声称为原生 System Prompt）。
3. **Prompt 预览一致性**：新增 `GET /api/agent-discussions/:id/agents/:kind/prompt`，与实际执行共用 `buildTeamPrompt()`；前端右侧详情面板支持按成员一键弹窗预览与复制完整提示词。
