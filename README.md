<div align="center">

# Agent Capability Hub

**自托管的一体化 AI Agent 能力中台 — 集本机多 Agent 协作工作台、Agent Skills 广场、MCP / REST 统一工具网关、细粒度 RBAC 授权与调用审计于一体**

[![CI](https://github.com/wangx-wx/agent-capability-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/wangx-wx/agent-capability-hub/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11-F69220.svg)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)

**简体中文** · [English](./README.en.md)

[核心特性](#核心特性) · [架构与时序](#agent-协作架构与交互时序) · [快速开始](#快速开始) · [环境变量](#环境变量) · [测试与部署](#测试与生产部署) · [参与贡献](#参与贡献--开源协议)

</div>

---

## 项目简介

**Agent Capability Hub** 面向个人开发者与技术团队，提供开箱即用的单机自托管 AI Agent 能力中台：

1. **多 Agent 原生协作**：在同一本地项目目录中编排 **Codex、Claude Code、Antigravity CLI、Pi** 四个原生 CLI，通过 `@成员` 接力与原生权限审批协同完成研发任务，保留完整 CLI 原生能力。
2. **Skills 发现与分发**：提供免登录的 Skills 广场与 GitHub 仓库来源管理，一键生成适配 13+ 主流 Agent 的 `npx skills` 安装命令。
3. **统一工具治理与审计**：将原生 MCP 服务与 REST API（手工定义 / OpenAPI / cURL）收敛到统一 `/mcp` 端点，配合角色级 RBAC、多 API Key 管理与调用审计分析，支持 SQLite（零配置默认）与 PostgreSQL。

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

- **本机多 Agent 协作工作台**：首页 Agent 协作入口（`/#/agent-discussions`）免登录直达，采用「可收缩项目与任务侧栏 + 顶部 Team Roster Bar 双视角主舞台 + 按需呼出的任务详情抽屉」布局。支持 1–4 位本机原生 CLI（Codex、Claude Code、Antigravity CLI、Pi），提供角色预设、增量自定义提示词、任务级协作协议编辑与建前完整 Prompt 预览；通过 `@成员` 接力协作，工作区内默认全权限、工作区外走原生权限审批卡片透传；细粒度过程日志不落数据库，单 Agent 视角直接只读解析原生会话文件（支持折叠、工具配对与图片渲染），并支持一键复制时间线长图与 Markdown 导出。
- **免登录 Skills 广场首页**：访问站点根路径 `/` 即可免鉴权浏览公开 Skills；支持按仓库筛选、关键词搜索与目标 Agent 选择（`antigravity`、`codex`、`claude-code`、`gemini-cli`、`cline`、`opencode` 等 13 种常用 Agent），一键复制 `npx skills` 安装命令并在本机执行。
- **GitHub Skills 来源发现与发布**：管理员登记公开 GitHub 仓库或子目录，在线解析 `SKILL.md` 元数据并按需选择发布；支持公开 / 受限（按角色可见）两级可见性，刷新快照时自动保留已有发布选择与角色授权。
- **统一 MCP 与 REST 服务接入**：支持原生 MCP（Streamable HTTP / SSE）工具同步差异预览确认，以及通过手工定义、OpenAPI 文档或 cURL 命令将 REST API 映射为标准 MCP 工具，并提供在线试调用。
- **细粒度角色授权（RBAC）**：按服务、工具与受限 Skills 粒度配置角色权限；多角色自动取并集，未授权资源默认隐藏并拒绝调用。
- **API Key 与调用审计分析**：支持多用户与多 API Key 签发/过期/吊销；所有通过 `/mcp` 的正式调用均持久化至所选数据库，提供调用趋势统计、成功率、耗时与明细查询。
- **现代化双模式体验**：基于「靛蓝星云（Indigo Nebula）」视觉体系，支持 **浅色 / 深色 / 跟随系统** 无闪烁三态切换，完整适配桌面、平板与移动端。

---

## 技术栈与仓库结构

- **后端 (`apps/api`)**：Node.js 24 LTS、Express 5、TypeScript 5.9、`@modelcontextprotocol/*` SDK、Kysely（默认 SQLite，可选 PostgreSQL）
- **前端 (`apps/web`)**：React 19、Vite 7、Tailwind CSS v4、Radix UI、Lucide Icons、Sonner
- **测试体系**：Vitest + Supertest（后端单元与接口测试）、Playwright（浏览器端到端测试）

```text
agent-capability-hub/
├── .github/        # CI 工作流、Dependabot 与 Issue / PR 模板
├── apps/
│   ├── api/        # Express 5 + MCP Server + SQLite/PostgreSQL (Kysely)
│   └── web/        # React 19 + Tailwind CSS v4 站点与工作台
├── docs/assets/    # README 预览截图资源
├── specs/          # 架构决策、协议边界与实施规格文档
└── data/           # 默认 SQLite 数据目录（运行后生成）
```

---

## Agent 协作架构与交互时序

Agent 协作模块采用 **单机轻架构（React 协作工作台 + Express `@` 接力调度器 + 轻量数据库索引 + 本机原生 CLI）**，不引入独立队列服务，不阉割 CLI 原生能力，且细粒度思考/工具过程不写入数据库。

### 整体架构图

```mermaid
flowchart LR
  subgraph Web["前端协作工作台 (apps/web)"]
    Left["可收缩侧栏：项目与任务树"]
    Center["主舞台：Team Roster Bar（协作主线 / 单 Agent 原生记录）+ @补全输入 + 长图分享"]
    Drawer["按需抽屉：任务详情与成员 Prompt / 协议配置"]
  end

  subgraph API["后端调度与接口层 (apps/api)"]
    Routes["REST API & SSE (/api/agent-discussions)"]
    Scheduler["Discussions 调度器 (@解析 / 串行兜底 / 6步上限)"]
    Journal["AgentJournal 纯内存事件缓冲 (SSE 实时流)"]
    Approval["原生审批挂起队列 (暂停空闲超时)"]
    Reader["TranscriptFiles 只读原生会话读取器"]
  end

  subgraph Storage["双层存储"]
    SQLite[("SQLite / PostgreSQL 轻量索引\n项目 / 任务 / 成员提示词 / sessionId / 主线最终结果")]
    NativeFS[("本机原生会话文件\n~/.codex · ~/.claude · ~/.pi · ~/.gemini")]
  end

  subgraph CLIs["本机原生 CLI 进程 (同项目工作区)"]
    Codex["Codex (app-server)"]
    Claude["Claude Code (stream-json)"]
    Agy["Antigravity CLI (acp)"]
    Pi["Pi (rpc)"]
  end

  Web <-->|"HTTP / SSE"| Routes
  Routes --> Scheduler
  Routes --> Reader
  Scheduler --> Journal
  Journal -->|"实时增量推送"| Routes
  Scheduler <--> Approval
  Approval <-->|"审批卡片 / 允许或拒绝"| Routes
  Scheduler <-->|"仅读写轻量元信息与主线"| SQLite
  Scheduler <-->|"原生协议 + resume 增量投喂"| CLIs
  CLIs -->|"各自原生落盘"| NativeFS
  Reader -->|"只读解析 / 分页 / 折叠"| NativeFS
```

### 协作与审批交互时序图

```mermaid
sequenceDiagram
  actor User as 用户 (浏览器工作台)
  participant API as Express API & 调度器
  participant Mem as 内存 SSE 总线
  participant DB as SQLite / PostgreSQL (轻量主线)
  participant Host as 主理人 CLI (如 Codex)
  participant Member as 成员 CLI (如 Pi)
  participant FS as 本机原生会话文件

  User->>API: 1. 创建任务 (1-4位Agent / 角色预设与自定义提示词) 并开始或发消息
  API->>DB: 保存项目、任务、成员提示词与用户消息
  API->>Host: 启动/resume 原生会话，投喂极简协作上下文

  loop 执行与原生权限审批
    Host-->>Mem: 流式思考 / 工具调用 / 文本增量 (不写数据库)
    Mem-->>User: SSE 实时推送状态与增量
    opt 触发工作区外或高危操作
      Host->>API: 原生权限请求 (approval / can_use_tool / request_permission)
      Note over API: 挂起 RPC 响应并暂停空闲超时计时
      API-->>User: SSE 推送「权限审批」内联卡片
      User->>API: POST /approvals/:id (allow / deny)
      API->>Host: 回传原生审批决定，恢复执行
    end
  end

  Host-->>API: 返回最终自然语言回复 (含 "@pi ...")
  Host->>FS: 原生写入完整会话 JSONL
  API->>DB: 仅持久化最终回复与 sessionId 映射 (agent_run_events 零写入)
  API-->>User: 协作主线展示最终结果

  API->>API: 解析 @pi (剥离代码块 / 忽略自提及 / 多@串行兜底 / 检查6步上限)
  API->>Member: 优先 resume 原生会话，仅增量投喂用户消息与 @pi 最终结果
  Member-->>API: 返回成员最终结果
  Member->>FS: 原生写入完整会话 JSONL
  API->>DB: 持久化成员最终回复

  alt 队长协调模式 (leader) 且未再 @他人
    API->>Host: 回到主理人汇总，完成后进入 waiting_user
  else 自由接力模式 (direct) 且未再 @他人
    API-->>User: 本轮自然结束，等待用户指令
  else 达到 6 步自动接力上限
    API-->>User: 暂停并提示「继续下一轮（再跑 6 步）」
  end

  User->>API: 切换单 Agent 视角 GET /agents/:kind/transcript
  API->>FS: 只读解析原生会话文件 (合并碎片 / 配对工具 / 默认折叠)
  API-->>User: 渲染清爽原生会话记录
```

---

## 快速开始

### 环境要求

- **Node.js** 24 LTS（仓库已通过 [`.node-version`](./.node-version) 指定）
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
- **Agent 协作工作台（免登录，仅限本机访问）**：`http://localhost:5173/#/agent-discussions`
- **管理工作台**：点击首页右上角「登录」，或直接访问 `http://localhost:5173/#/overview`
- **后端 API & MCP 端点**：默认监听 `http://0.0.0.0:3100`（前端开发代理已自动转发 `/api` 与 `/mcp`）
- **SQLite 数据库**：默认保存在 `data/agent-capability-hub.sqlite`

---

## 环境变量

Agent 协作入口为 `http://localhost:5173/#/agent-discussions`，无需登录，匿名接口仅支持本机访问。平台、浏览器和 CLI 在同一台机器运行；添加项目时可选择 macOS 文件夹或填写绝对路径。CLI 应安装并登录在后端运行账号下；Antigravity 首次登录可运行 `agy acp --login`。详细使用、原生记录与验证边界见[项目工作台实施记录](./specs/20261130-agent-project-implementation.md)。

完整示例见 [`.env.example`](./.env.example)：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `ADMIN_USERNAME` | `admin` | 初始管理员账号 |
| `ADMIN_PASSWORD` | — | 初始管理员密码（必填，建议使用高强度随机密码） |
| `API_HOST` | `0.0.0.0` | API 服务监听地址 |
| `API_PORT` | `3100` | API 服务监听端口 |
| `AGENT_COLLABORATION_ENABLED` | `true` | 是否启用本机 Agent 协作工作台：`true` 启用，`false` 关闭（关闭后不加载后端协作路由/调度器及前端协作分包资源） |
| `DATABASE_DIALECT` | `sqlite` | 数据库类型：`sqlite` 或 `postgres` |
| `DATABASE_PATH` | `data/agent-capability-hub.sqlite` | SQLite 数据库文件路径（仅 SQLite；可选） |
| `DATABASE_URL` | — | PostgreSQL 连接字符串（`DATABASE_DIALECT=postgres` 时必填） |
| `MCP_PUBLIC_ORIGIN` | — | 对外展示的 MCP 服务基址（如 `https://api.example.com`）；留空时前端依次回退到 `VITE_MCP_BASE_URL` → `VITE_API_BASE_URL` → `window.location.origin` |
| `CORS_ALLOWED_ORIGINS` | — | 允许跨域访问 `/api/*` 的浏览器 Origin（逗号分隔，前后端分离部署时配置） |
| `SESSION_COOKIE_SAME_SITE` | `strict` | 会话 Cookie 的 `SameSite` 策略：`strict`、`lax` 或 `none`（`none` 自动启用 `Secure`，用于跨站 HTTPS 部署） |
| `MCP_ALLOWED_ORIGINS` | `http://localhost:5173` | 允许的浏览器 Origin（逗号分隔；无 Origin 请求默认放行） |
| `MCP_MAX_IMPORT_BYTES` | `10485760` | OpenAPI / 导入内容最大字节数 |
| `MCP_MAX_REQUEST_BYTES` | `10485760` | 单次 MCP 请求最大字节数 |
| `MCP_MAX_RESPONSE_BYTES` | `10485760` | 单次 MCP 响应最大字节数 |
| `MCP_MAX_SCHEMA_DEPTH` | `64` | JSON Schema 最大嵌套深度 |
| `MCP_MAX_SCHEMA_NODES` | `100000` | JSON Schema 最大节点数 |

> 更改 `DATABASE_DIALECT` 只会让服务连接对应的数据源并运行迁移，不会把已有 SQLite 数据复制到 PostgreSQL。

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

建议通过 Nginx / Caddy 等反向代理提供 `apps/web/dist/` 静态资源，并将 `/api` 与 `/mcp` 同源代理至后端服务端口。API Key 与下游静态凭据以明文保存在所选数据库中，请按生产安全规范保护 SQLite 数据库文件，或限制 PostgreSQL 账号权限并保护备份（详见 [`SECURITY.md`](./SECURITY.md)）。

---

## 相关规格文档

- [Agent 原生协作、`@` 接力与会话渲染重构规格](./specs/20261130-agent-native-mention-collab.md) — 原生能力恢复、工作区外原生审批、`@` 接力调度与轻存储架构
- [PostgreSQL 与 SQLite 双数据库支持](./specs/20261202-kysely-postgres-support.md) — Kysely 多方言适配、迁移与连接配置
- [接入与部署运维说明](./specs/20261123-mcp-operations.md) — MCP/REST 管理流程、OpenAPI/cURL 导入、Claude Code/Codex 客户端配置与接口索引
- [Skills 广场实施与接口说明](./specs/20261128-skills-hub-implementation.md) — GitHub 发现机制、刷新快照与可见性权限边界
- [后端目录约定](./specs/20261123-backend-directory-structure.md) — 业务模块、迁移脚本与测试目录归属
- [UI 布局与主题系统规格](./specs/20261128-ui-layout-refresh.md) — 免鉴权首页、无双侧栏布局与双模式主题体系

---

## 参与贡献 & 开源协议

欢迎提交 Issue 或 Pull Request！参与开发前请阅读：
- [贡献指南（CONTRIBUTING.md）](./CONTRIBUTING.md)
- [变更日志（CHANGELOG.md）](./CHANGELOG.md)
- [安全策略（SECURITY.md）](./SECURITY.md)
- [行为准则（CODE_OF_CONDUCT.md）](./CODE_OF_CONDUCT.md)

本项目基于 [MIT License](./LICENSE) 开源。
