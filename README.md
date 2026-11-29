<div align="center">

# Agent Capability Hub

**自托管的一体化 AI Agent 能力中台 — 统一管理 MCP 服务、REST API 工具、Agent Skills 广场、角色授权与调用审计**

[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11-F69220.svg)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)

**简体中文** · [English](./README.en.md)

</div>

---

## 界面预览

| Skills 广场（浅色模式） | Skills 广场（深色模式） |
| :---: | :---: |
| ![Skills 广场浅色](./docs/assets/skills-plaza-light.png) | ![Skills 广场深色](./docs/assets/skills-plaza-dark.png) |

| 角色与授权（浅色模式） | 角色与授权（深色模式） |
| :---: | :---: |
| ![角色与授权浅色](./docs/assets/roles-light.png) | ![角色与授权深色](./docs/assets/roles-dark.png) |

---

## 核心特性

- **本地 Agent 协作**：管理员选择本机工作区，在平台启动 Codex、Claude Code、Antigravity CLI 和 Pi 的专用会话，自动完成提案、相互审阅、修订与汇总；支持实时输出、补充要求、暂停/继续、取消、失败重试和 Markdown 方案导出。各 CLI 需安装并登录，当前真实联调已通过 Codex 与 Pi，四 Agent 联合验收仍受 Antigravity 登录及 Claude 限流影响。
- **免登录 Skills 广场首页**：访问站点根路径 `/` 即可免鉴权浏览公开 Skills；支持按仓库筛选、关键词搜索与目标 Agent 选择（`antigravity`、`codex`、`claude-code`、`gemini-cli`、`cline`、`opencode` 等 13 种常用 Agent），一键复制 `npx skills` 安装命令并在本机执行。
- **GitHub Skills 来源发现与发布**：管理员登记公开 GitHub 仓库或子目录，在线解析 `SKILL.md` 元数据并按需选择发布；支持公开 / 特殊（按角色可见）两级可见性，刷新快照时自动保留已有发布选择与角色授权。
- **统一 MCP 与 REST 服务接入**：支持原生 MCP（Streamable HTTP / SSE）工具同步差异预览确认，以及通过手工定义、OpenAPI 文档或 cURL 命令将 REST API 映射为标准 MCP 工具，并提供在线试调用。
- **细粒度角色授权（RBAC）**：按服务、工具与受限 Skills 粒度配置角色权限；多角色自动取并集，未授权资源默认隐藏并拒绝调用。
- **API Key 与调用审计分析**：支持多用户与多 API Key 签发/过期/吊销；所有通过 `/mcp` 的正式调用均持久化至本地 SQLite，提供调用趋势统计、成功率、耗时与明细查询。
- **现代化双模式体验**：基于「靛蓝星云（Indigo Nebula）」视觉体系，支持 **浅色 / 深色 / 跟随系统** 无闪烁三态切换，完整适配桌面、平板与移动端。

---

## 技术栈与仓库结构

- **后端 (`apps/api`)**：Node.js 24 LTS、Express 5、TypeScript、`@modelcontextprotocol/*` SDK、Kysely + `better-sqlite3`（单实例 SQLite 持久化）
- **前端 (`apps/web`)**：React 19、Vite 7、Tailwind CSS v4、Radix UI、Lucide Icons、Sonner
- **测试体系**：Vitest + Supertest（后端单元与接口测试）、Playwright（浏览器端到端测试）

```text
agent-capability-hub/
├── apps/
│   ├── api/        # Express 5 + MCP Server + SQLite (Kysely)
│   └── web/        # React 19 + Tailwind CSS v4 站点与工作台
├── docs/assets/    # README 预览截图资源
├── specs/          # 架构决策、协议边界与实施规格文档
└── data/           # 默认 SQLite 数据目录（运行后生成）
```

---

## 快速开始

### 环境要求

- **Node.js** 24 LTS
- **pnpm** 11（仓库已固定 `pnpm@11.9.0`）

### 安装与启动

```bash
git clone https://github.com/wangx-wx/agent-capability-hub.git
cd agent-capability-hub
pnpm install --frozen-lockfile
cp .env.example .env
```

编辑 `.env`，设置管理员初始账号与强密码（`ADMIN_USERNAME`、`ADMIN_PASSWORD`），然后启动开发服务：

```bash
pnpm dev
```

启动完成后：
- **Skills 广场（免登录首页）**：`http://localhost:5173/`
- **管理工作台**：点击首页右上角「登录」，或直接访问 `http://localhost:5173/#/overview`
- **后端 API & MCP 端点**：默认监听 `http://0.0.0.0:3100`（前端开发代理已自动转发 `/api` 与 `/mcp`）
- **SQLite 数据库**：默认保存在 `data/agent-capability-hub.sqlite`

---

## 环境变量

本地 Agent 协作入口为 `http://localhost:5173/#/agent-discussions`，使用管理员账号登录。工作区路径属于后端所在机器，CLI 应安装在后端运行账号的 `PATH` 中；Antigravity 接入使用 `agy acp`，首次登录可运行 `agy acp --login`。讨论模式默认限制项目写入，使用原生配置和权限控制，不接管已打开的终端或 IDE 会话。详细接口、预算及验证边界见[实施记录](./specs/20261129-agent-collaboration-implementation.md)。

完整示例见 [`.env.example`](./.env.example)：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `ADMIN_USERNAME` | `admin` | 初始管理员账号 |
| `ADMIN_PASSWORD` | — | 初始管理员密码（必填，建议使用高强度随机密码） |
| `API_HOST` | `0.0.0.0` | API 服务监听地址 |
| `API_PORT` | `3100` | API 服务监听端口 |
| `DATABASE_PATH` | `data/agent-capability-hub.sqlite` | SQLite 数据库文件路径（可选） |
| `MCP_ALLOWED_ORIGINS` | `http://localhost:5173` | 允许的浏览器 Origin（逗号分隔；无 Origin 请求默认放行） |
| `MCP_MAX_IMPORT_BYTES` | `10485760` | OpenAPI / 导入内容最大字节数 |
| `MCP_MAX_REQUEST_BYTES` | `10485760` | 单次 MCP 请求最大字节数 |
| `MCP_MAX_RESPONSE_BYTES` | `10485760` | 单次 MCP 响应最大字节数 |
| `MCP_MAX_SCHEMA_DEPTH` | `64` | JSON Schema 最大嵌套深度 |
| `MCP_MAX_SCHEMA_NODES` | `100000` | JSON Schema 最大节点数 |

---

## 测试与生产部署

### 常用命令

```bash
pnpm typecheck   # 全仓 TypeScript 类型检查
pnpm test        # 后端 Vitest 单元与 API 集成测试
pnpm test:e2e    # Playwright 浏览器端到端测试（独立内存库，优先复用本机 Chrome）
pnpm build       # 构建前后端生产产物
```

> 运行 `pnpm test:e2e` 时，可通过 `PLAYWRIGHT_CHROME_PATH` 指定本机浏览器路径；测试结束后会自动清理服务器、浏览器与临时数据库。

### 生产部署

```bash
pnpm build
pnpm --filter @ach/api start
```

建议通过 Nginx / Caddy 等反向代理提供 `apps/web/dist/` 静态资源，并将 `/api` 与 `/mcp` 同源代理至后端服务端口。API Key 与下游静态凭据存储于 SQLite，请按生产安全规范保护数据库目录及备份（详见 [`SECURITY.md`](./SECURITY.md)）。

---

## 相关规格文档

- [接入与部署运维说明](./specs/20261123-mcp-operations.md) — MCP/REST 管理流程、OpenAPI/cURL 导入、Claude Code/Codex 客户端配置与接口索引
- [Skills 广场实施与接口说明](./specs/20261128-skills-hub-implementation.md) — GitHub 发现机制、刷新快照与可见性权限边界
- [后端目录约定](./specs/20261123-backend-directory-structure.md) — 业务模块、迁移脚本与测试目录归属
- [UI 布局与主题系统规格](./specs/20261128-ui-layout-refresh.md) — 免鉴权首页、无双侧栏布局与双模式主题体系

---

## 参与贡献 & 开源协议

欢迎提交 Issue 或 Pull Request！参与开发前请阅读：
- [贡献指南（CONTRIBUTING.md）](./CONTRIBUTING.md)
- [安全策略（SECURITY.md）](./SECURITY.md)
- [行为准则（CODE_OF_CONDUCT.md）](./CODE_OF_CONDUCT.md)

本项目基于 [MIT License](./LICENSE) 开源。
