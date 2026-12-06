# 开源｜告别 MCP 乱配与胶水代码：用 Agent Capability Hub 打造你的 AI Agent 能力中台


---

过去一年，AI Coding Agent 的生态发展太快了。很多开发者现在的日常状态是：电脑上同时装着 Claude Code、Codex、Gemini CLI、Cline、OpenCode 等好几款工具，不同任务切不同的 Agent。

工具一多，能力管理的痛点立刻就暴露出来了：

1. **MCP 配置散落各处**：每换一个客户端就要把一堆 MCP 地址和 Token 重配一遍，下游服务的真实密钥也跟着散落在每个人的本机配置文件里。
2. **存量 REST API 难接入**：公司内部和手头现成的 HTTP 接口明明都在那儿，想让 Agent 调用，却不得不专门写一堆 MCP Server 胶水代码。
3. **Agent Skills 找不到、不好装**：GitHub 上好用的 `SKILL.md` 到处都是，但团队里只能靠群里发链接口口相传；更麻烦的是，不同 Agent 的安装命令还不一样。
4. **权限和调用全靠盲猜**：谁能调哪个接口、谁调过什么工具、成功率和耗时怎么样，完全是个黑盒。

为了解决这些实际问题，我做并开源了 **Agent Capability Hub**（MIT 协议）——一套开箱即用、可单机自托管的 **AI Agent 能力中台**。

> 项目里其实还内置了「本机多 Agent 原生协作工作台」，不过为了让大家先吃透最容易在个人和团队落地的主体部分，**今天这篇文章聚焦在它的能力中台部分**，多 Agent 协作留到下一篇单独拆解。

下面分两部分展开：**先介绍项目架构和核心优点，再带大家从零启动，完整走一遍实际操作流程。**

---

## 第一部分：项目介绍与核心优点

### 1. 它到底是什么？

一句话概括：**Agent Capability Hub 是一个自托管的 AI Agent 能力中台**。

它站在你的各类能力源（GitHub Skills 仓库、上游原生 MCP、内部 REST API）和你的各类 Agent 客户端（Claude Code、Codex、Antigravity、Gemini CLI、Cline 等）之间，统一完成**发现、转换、聚合、授权与审计**：

![Agent Capability Hub — AI Agent 能力中台整体架构](./assets/architecture-hub.png)

---

### 2. 五大核心优点

#### 优点一：像“应用商店”一样的免登录 Skills 广场
打开站点首页就是免登录的 Skills 广场，支持按仓库筛选和关键词搜索。选中你正在使用的 Agent（内置适配 `claude-code`、`codex`、`antigravity`、`gemini-cli`、`cline`、`opencode` 等 **13+ 主流 Agent**），就能一键复制对应的 `npx skills` 安装命令。

在管理后台，管理员只需登记公开 GitHub 仓库或子目录，系统会自动解析 `SKILL.md` 元数据，支持按需勾选发布，并可设为「公开」或「按角色受限」。更省心的是，**后续刷新仓库快照时，已有发布选择和角色授权都会自动保留**，不用每次重配。

![Skills 广场（浅色模式）](./assets/skills-plaza-light.png)

![Skills 广场（深色模式）](./assets/skills-plaza-dark.png)

#### 优点二：零胶水代码，REST API 秒变标准 MCP 工具
除了接入上游原生 MCP（支持 Streamable HTTP / SSE，且**同步工具前会展示新增、修改、删除的差异预览**，避免上游静默变更），项目最实用的一点是**把存量 REST API 直接映射成标准 MCP 工具**：

* 支持**手工表单定义**
* 支持导入 **OpenAPI 3.0 / 3.1** 文档（JSON / YAML 均可）
* 甚至直接**粘贴一条现成的 cURL 命令**就能解析成工具（纯静态解析，不执行 shell，安全可控）

配置完还能在控制台直接点击「**试调用**」验证入参和返回，不用来回切客户端盲调。

更重要的是，**REST API to MCP 这一层预留了面向企业落地的认证扩展能力**：开箱即可使用服务端托管的静态请求头（Bearer Token、API Key、Basic Auth 等）；而在企业实际业务场景中，也可以基于统一凭证解析入口做定制扩展——例如对接企业级的 **统一授权中心（SSO / OAuth2 / OIDC）**、内部 IAM 网关或动态签发短期令牌，按当前调用用户的真实身份向不同下游业务系统透传或换取权限，既不改造存量业务接口，又能满足企业级的合规与安全审计要求。

#### 优点三：统一 `/mcp` 收口，也支持按服务独立挂载
接入网关后，你可以把所有已授权工具收敛到同一个 `/mcp` 端点——Agent 客户端只需配一次，后台增减工具、调整权限，客户端无感知生效。

如果你希望某个项目或某个 Agent 只看到单一业务服务，网关也支持按命名空间独立接入（`/{namespace}/mcp`）。不同服务的同名工具会自动按 `namespace__originalName` 隔离，避免命名冲突。

#### 优点四：真正能落地的权限管控与审计闭环
* **细粒度 RBAC**：授权细到**单个工具**和**受限 Skills**；多角色自动取并集，未授权的资源默认对用户隐藏并拒绝调用。
* **凭据集中托管**：下游服务的真实 Token / API Key 托管在服务端，出站时独立注入且无法被工具参数覆盖；成员本机只需使用平台签发的 API Key，支持设置过期时间和随时吊销。
* **可观测且兼顾隐私**：所有通过 `/mcp` 发起的正式调用都会持久化落库，后台提供调用趋势、成功率、耗时和单次明细查询。同时，**审计默认只记录元数据，不落盘业务参数和响应正文**，排障和合规两不误。

![角色与授权（浅色模式）](./assets/roles-light.png)

![角色与授权（深色模式）](./assets/roles-dark.png)

#### 优点五：极致轻量、按需裁剪、平滑扩展
项目基于 Node.js 24 + React 19 构建，**默认 SQLite 零配置启动**，不需要额外拉起 Redis 或消息队列，个人在笔记本或一台小 VPS 上几分钟就能跑起来。

当团队规模扩大时，只需改一下环境变量就能通过 Kysely 无缝切换到 **PostgreSQL**，也支持前后端分离部署。如果你只打算把它当纯粹的能力中台部署在服务器上，把 `.env` 里的 `AGENT_COLLABORATION_ENABLED` 设为 `false`，就能彻底关闭本机协作模块，不加载多余的前后端资源。

---

## 第二部分：实际操作（从启动到真实调用全流程）

光说优点不够直观，下面我们按真实使用路径，从零启动服务，完整走一遍 **Skills 分发 → cURL 转 MCP → 权限与 Key 签发 → Claude Code / Codex 实测调用 → 查看调用审计**。

### 步骤一：3 分钟部署启动

确保本机已安装 **Node.js 24 LTS** 和 **pnpm 11**，执行以下命令：

```bash
git clone https://github.com/wangx-wx/agent-capability-hub.git
cd agent-capability-hub
pnpm install --frozen-lockfile
cp .env.example .env
```

打开 `.env`，配置初始管理员账号密码；如果本次只使用能力中台功能，可以顺手关闭本机协作开关：

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your-strong-password
AGENT_COLLABORATION_ENABLED=false
```

启动服务：

```bash
pnpm dev
```

启动完成后：
* 打开 `http://localhost:5173/` 即可免登录访问 **Skills 广场**；
* 点击右上角「登录」，使用刚才设置的管理员账号进入管理后台；
* 后端 API 与统一 MCP 网关默认监听在 `http://localhost:3100`。

---

### 步骤二：在 Skills 广场登记 GitHub 仓库并一键安装

假设你想把某个公开的 Skills 仓库收编到团队广场里：

1. 管理员登录后台，进入左侧「**Skills 来源**」页面，点击登记来源，填入目标 GitHub 仓库地址（支持指定 `ref` 分支和子目录 `subpath`）。
2. 点击「**刷新**」，系统会在线抓取并解析仓库中的 `SKILL.md` 元数据，生成快照列表。
3. 在快照中勾选你想开放给团队的 Skill，设置可见性为「**公开**」或「**受限**」（受限条目后续可在「角色与授权」中按角色分配）。

![skills管理](./assets/skills管理.png)

4. 发布完成后，切回免登录首页 `http://localhost:5173/`：
   * 通过搜索框或仓库筛选找到目标 Skill；
   * 在目标 Agent 下拉框中选择你常用的工具（比如 `claude-code` 或 `codex`）；
   * 点击一键复制生成的 `npx skills ...` 命令，在终端里粘贴回车即可完成安装。

---

### 步骤三：零代码接入工具（cURL 一键转 MCP + 原生 MCP 同步）

这是最爽的一步。我们分别演示把一条内部 REST 接口变成 MCP 工具，以及纳管一个现有的原生 MCP 服务。

#### 3A. 粘贴一条 cURL，把 REST API 变成标准 MCP 工具

假设团队内部有一个查询工单状态的 HTTP 接口，平时你用这条 `curl` 调试：

```bash
curl -X GET "https://api.internal.example.com/v1/tickets/1024?include_logs=true" \
  -H "Authorization: Bearer internal-secret-token"
```

在 Agent Capability Hub 里把它变成 MCP 工具只需 4 步：

1. 进入「**MCP 服务**」→ 点击「**接入服务**」→ 选择「**REST API**」→ 选择「**cURL**」。
2. 直接把上面的 `curl` 文本粘贴进去并点击解析。
3. 在**导入预览页**里，系统会自动提取出目标地址、路径、Query 参数与 Schema。你可以把 `/v1/tickets/1024` 调整为路径模板 `/v1/tickets/{ticketId}`，确认参数类型和示例值，并把 `Authorization` 固定认证头保存到服务端凭证中，最后确认保存。
4. 保存后自动进入服务详情页，在工具列表点击「**试调用**」，填入 `ticketId` 直接发一次请求，确认返回正常。（*注：试调用仅用于验证配置，不会污染正式审计日志。*）

![curl-to-mcp](./assets/curl-to-mcp.png)

*(如果你手头有现成的 OpenAPI 3.0 / 3.1 JSON 或 YAML 文档，在接入方式里选「OpenAPI」直接粘贴、上传或填 URL，同样支持预览挑选后批量生成 MCP 工具。在企业内网落地时，也可以把这里的静态下游认证头替换为你们自己的企业级统一授权解析逻辑，实现不同成员调用同一 REST 工具时自动携带各自的企业身份凭证。)*

#### 3B. 纳管现有上游原生 MCP 服务

如果你手里本来就有现成的原生 MCP 服务（Streamable HTTP 或 SSE）：

1. 同样点击「**接入服务**」→ 选择「**原生 MCP**」，填写服务名称、命名空间、上游 URL 以及静态请求头。
2. 点击「**测试连接**」确认网络和鉴权无误。
3. 点击「**同步工具**」——系统不会直接覆盖线上目录，而是先弹出**工具变更差异预览**，清楚标出哪些是新增、哪些有修改、哪些待删除；核对无误后点击确认，工具才正式进入目录（新同步的工具默认处于未授权状态，不会意外暴露）。

![mcp](./assets/mcp.png)

---

### 步骤四：配置 RBAC 角色授权 & 签发用户 API Key

工具接进来之后，接下来按最小权限原则开放给使用者：

1. 进入「**角色与授权**」，创建一个新角色（例如 `研发日常工具`）。
2. 在该角色下，精确勾选刚才导入的工单查询工具（以及需要的受限 Skills）——服务目录授权不会自动放行未勾选的子工具，安全边界非常清晰。
3. 在用户管理中把该角色分配给普通用户账号。
4. 使用该普通用户登录控制台，进入 **API Key 管理**，签发一把新的 API Key（可按需设置过期时间，发现泄露随时一键吊销）。

![api-key](./assets/api-key.png)

---

### 步骤五：一行命令接入 Claude Code / Codex，实测调用并查看审计

拿到平台 API Key 后，本地 Agent 客户端的配置只需要一行命令。

#### 接入 Claude Code

```bash
claude mcp add --transport http --scope local agent-hub http://localhost:3100/mcp \
  --header "Authorization: Bearer <你的平台API-Key>"
```

如果你希望把配置提交到项目仓库的 `.mcp.json` 里共享给队友，建议用环境变量引用 Key，避免明文入库：

```json
{
  "mcpServers": {
    "agent-hub": {
      "type": "http",
      "url": "http://localhost:3100/mcp",
      "headers": {
        "Authorization": "Bearer ${ACH_API_KEY}"
      }
    }
  }
}
```

#### 接入 Codex

```bash
export ACH_API_KEY="<你的平台API-Key>"
codex mcp add agent-hub --url http://localhost:3100/mcp --bearer-token-env-var ACH_API_KEY
```

*(小技巧：如果只想给某个客户端挂载单一命名空间的服务，把上面命令里的 `/mcp` 换成 `/{namespace}/mcp` 即可。)*

#### 实测调用与审计回看

1. 启动 Claude Code 或 Codex，直接用自然语言提问（例如：“查一下广州的美食，从武汉到广州的行程”）。可以看到 Agent 自动发现了网关暴露的标准 MCP 工具并完成调用、返回结果。

![cli](./assets/cli.png)

2. 切回管理员控制台，打开左侧「**调用审计**」：
   * 顶部图表实时展示调用趋势、总次数、成功率与耗时分布；
   * 下方明细表记录了每一次正式调用的用户、服务、工具名、时间与执行状态。

![审计](./assets/审计.png)

到此，一套完整的**“Skills 分发 + 零代码 REST/MCP 接入 + 细粒度授权 + 客户端调用 + 审计回溯”**链路就全部跑通了。

---

## 生产环境部署一句话提示

如果要把能力中台长期部署到内网或公网服务器给团队使用，只需三步：

1. 执行 `pnpm build` 构建前后端产物，并用 `pnpm --filter @ach/api start` 启动后端；
2. 用 Nginx / Caddy 托管 `apps/web/dist/`，并将 `/api/`、`/mcp` 和 `/{namespace}/mcp` 反向代理至后端端口（**注意为 MCP 路径配置 `proxy_buffering off;` 并调大读超时**）；
3. 团队数据量上来后，在 `.env` 中设置 `DATABASE_DIALECT=postgres` 与 `DATABASE_URL` 即可无缝切换至 PostgreSQL。

---

## 开源地址与下期预告

**Agent Capability Hub** 已基于 MIT 协议完全开源，欢迎 Star、提 Issue 或参与贡献：

* **GitHub 仓库**：https://github.com/wangx-wx/agent-capability-hub

**互动一下**：你平时主要用哪几款 AI Coding Agent？在团队里管理 MCP、内部接口或 Skills 时遇到过什么槽点？欢迎在评论区聊聊，说不定下一版的特性就来自你的建议。

**下期预告**：下一篇文章，我会带大家实操拆解这个项目的另一大核心模块——**本机多 Agent 原生协作工作台**，看看如何让 **Codex、Claude Code、Antigravity CLI、Pi** 在同一个本地代码目录里，通过 `@成员` 接力协作、原生权限审批卡片一起完成复杂研发任务。感兴趣的话记得点个关注，下期见！
