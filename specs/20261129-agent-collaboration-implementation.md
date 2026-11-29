# 本地 Agent 协作实施记录

## 授权与范围

2026-11-29，用户指示“开始实施吧”，并确认采用[方案规格](20261129-local-agent-collaboration.md)中的三类公共测试边界：平台 HTTP/事件接口与真实 SQLite、Agent 子进程/原生协议、浏览器用户操作。

从已有规格分支 dev_agent_collab_261129 继续实施，不合入 main，不推送。使用 TDD，一个行为一个红→绿切片，完成后提交。

默认实现取舍：管理员入口；平台专用会话；本机运行账号及原生登录；固定提案、审阅、修订、汇总四阶段；第一位参与者汇总；每回合 90 秒、讨论最多 10 分钟、每回合回答正文 256 KiB、协议流 4 MiB、发送上下文 64 KiB。预算在服务配置层设置，默认不暴露通用流程编辑器。

2026-11-29 复测修订：原条款“每回合原生输出 256 KiB”由回答与协议流分别限额取代。Claude 的逐 token 状态通知明显大于回答正文，不能把元数据算入回答预算；原生重试通知也不代表回合最终失败。

讨论阶段采用原生只读/plan 模式及工具限制；不绕过审批。Pi 禁用扩展和 MCP，仅允许读取工具；Claude 限制读取工具并关闭 MCP 接入。原生 hooks 与运行时自身文件仍属于其配置行为，不宣称拥有通用操作系统隔离。

## 真实接口验证

2026-11-29 复测完成：Antigravity CLI 和 Claude Code 均通过生产连接器连续两轮验证；四个真实 Coding Agent 的完整后台讨论通过，共 13 条发言（4 提案、4 审阅、4 修订、1 汇总），每次审阅和修订关联另外三位的意见，最终保留共识与未决事项。模型及登录由本机 CLI 配置决定，验证不要求每种运行时固定使用某厂商模型。以下初始受阻记录保留用于追溯。

Codex 和 Pi 在本机均完成真实连续两轮会话；Claude 供应商限流，Antigravity CLI 需要登录。具体证据和验收限制见[验证记录](../dev-artifacts/agent-collab-20261129/REPORT.md)。这些限制不替代后续真实四 Agent 讨论验收。

## 进度

- 工作区登记完成首个公共 HTTP 红→绿切片。
- 四种连接器的外部进程协议测试通过；连续会话、输出分片、取消、异常退出和旧回合事件均通过公共连接器边界验证。
- 自动讨论、SQLite 持久化、SSE 实时输出和网页闭环已实现。入口为 `#/agent-discussions`，仅管理员可见。
- 支持补充要求、暂停/继续、取消、失败重试、引用追溯和 Markdown 导出；汇总途中新增要求会触发有界的再次汇总，完成状态与输入登记通过事务协调。
- 重试使用新的原生会话并恢复完整公开上下文（包括自身旧提案），保留已经成功的同伴发言；不承诺恢复原生私有推理或工具历史。
- 额外工具权限请求停止回合并显示原因，用户调整任务后可重试；第一版不提供逐项工具审批界面。
- 退出服务先停止自有任务及实时流，再关闭 HTTP 连接和 SQLite。新模块权限检查只作用于 Agent 路由，不改变普通用户的个人审计访问。

## API 与使用

| 接口 | 用途 |
| --- | --- |
| `GET /api/admin/coding-agents` | 检查四种 CLI 是否安装，认证在运行时验证 |
| `GET/POST /api/admin/agent-workspaces` | 列出、登记本机规范化目录 |
| `GET/POST /api/admin/agent-discussions` | 列出、创建话题及参与者职责 |
| `GET /api/admin/agent-discussions/:id` | 当前状态、成员、发言、引用和结果 |
| `GET /api/admin/agent-discussions/:id/events` | 经认证的 SSE 快照，支持重连及写入反压 |
| `POST /api/admin/agent-discussions/:id/start` | 开始、继续或重试 |
| `POST /api/admin/agent-discussions/:id/pause` | 完成已提交回合后停止安排下一阶段 |
| `POST /api/admin/agent-discussions/:id/cancel` | 取消并释放自有任务 |
| `POST /api/admin/agent-discussions/:id/messages` | 登记下一回合需要处理的用户补充 |

在后端运行账号的 PATH 中安装各 CLI 并完成原生登录。登录网页管理员账号 → Agent 协作 → 登记工作区 → 新建讨论 → 选择 2–4 位参与者 → 开始。Antigravity 本轮使用 CLI ACP 接口，登录命令为 `agy acp --login`；桌面会话接管留待后续。

## 交付验证与限制

- 最新全量后端：55 文件、120 测试通过，新增 Agent 测试 27 个；最终命令使用 `vitest run --maxWorkers=4`。
- 浏览器相关回归：4 测试通过（四连接器讨论闭环、侧栏、Skills 两项）；最终新增页面再次单独通过。浏览器 Agent 进程为受控原生协议夹具，不代表四种供应商均已真实运行。
- 全仓类型检查及生产构建通过；已检查并查看桌面、390px 移动端截图，无页面横向溢出。新生产文件均低于 500 行。
- 真实后台 Codex ↔ Pi：完成提案、审阅、修订、汇总，共 7 条 Agent 发言，实际互相回应退款幂等、乱序和查单超时问题，保留未决事项。
- 初次四种真实 CLI 联合尝试曾受 Antigravity 认证和 Claude 旧环境限制影响。该限制已由上述成功复测取代，完整记录见 `live-four-final.txt` 与 `live-codex-claude-antigravity-pi.json`。
- 本次通过失败测试修复 Claude `api_retry` 被误判为最终失败，并分离协议流与回答预算；追加终态失败、正文超限、协议超限测试。最新类型检查和构建通过。
- 并行构建期间旧 Skills 预算测试出现一次时序失败；未修改该测试，隔离运行、限制四个测试 worker 后完整通过。原始失败及成功记录均保留。

日志、真实讨论记录、截图及中间验证产物见[交付记录](../dev-artifacts/agent-collab-20261129/REPORT.md)。本轮提交到需求分支，尚未合入 main 或推送。
