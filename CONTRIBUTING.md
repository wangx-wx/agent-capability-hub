# Contributing to Agent Capability Hub

感谢你对 **Agent Capability Hub** 的关注！无论是反馈 Bug、提出功能建议、完善文档，还是直接提交代码，我们都非常欢迎。

## 开发环境要求

- **Node.js** 24 LTS（仓库已通过 `.node-version` 指定，推荐使用 nvm / fnm / Volta 自动切换）
- **pnpm** 11（仓库已声明 `packageManager: pnpm@11.9.0`）
- 本机 Chrome / Chromium（运行 Playwright 端到端测试时优先复用，可通过 `PLAYWRIGHT_CHROME_PATH` 指定）
- 编辑器建议启用 `.editorconfig` 支持以保持缩进与换行风格一致

## 本地启动

```bash
pnpm install --frozen-lockfile
cp .env.example .env
# 编辑 .env 设置 ADMIN_USERNAME 与 ADMIN_PASSWORD
pnpm dev
```

- 前端站点：`http://localhost:5173`（默认首页为免登录 Skills 广场，Agent 协作工作台位于 `/#/agent-discussions`，管理控制台位于 `/#/overview`）
- 后端 API：`http://0.0.0.0:3100`

## 开发流程与规范

1. **分支命名**：从最新 `main` 切出新分支（例如 `feat/<topic>`、`fix/<topic>` 或 `dev_<需求>_<yyMMdd>`）。
2. **代码风格与规模**：
   - 使用 TypeScript 严格模式，保持变更聚焦、最小化。
   - 单个生产代码文件原则上不超过 500 行（测试文件除外）。
   - 架构决策、协议与边界变更同步记录在 `specs/` 目录。
3. **提交信息规范**：遵循 Conventional Commits 格式 `type(scope): desc`，其中 `type` 取 `feat`、`fix`、`docs`、`style`、`refactor`、`test`、`chore`、`perf`。
4. **测试验证**：提交 Pull Request 前，请确保以下命令全部通过：

```bash
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

## 提交 Pull Request

- 清楚描述改动背景、实现方式与验证结果。
- 如涉及 UI 变动，建议在 PR 中附上浅色与深色模式的关键截图。
- 关联对应的 Issue（例如 `Closes #123`）。
