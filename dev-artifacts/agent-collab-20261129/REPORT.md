# 本地 Agent 协作验证记录

## 最新复测：四种真实 Agent 已通过

- Antigravity CLI 与 Claude Code 均通过连续两轮生产连接器验证，能够复述上一轮标记。
- 后台四方真实讨论完成 13 条发言：4 条提案、4 条审阅、4 条修订及 1 条汇总，审阅/修订引用另外三位的意见。实际回应涵盖退款号唯一范围、组合键、渠道流水复用、返回语义和保留期；最终保留未决事项。
- 证据：`native-antigravity-production.json`、`native-claude-production.json`、`native-claude-after-terminal-restart.txt`、`live-four-final.txt`、`live-codex-claude-antigravity-pi.json`。
- 修复：Claude `api_retry` 是重试进度，应等待最终 `result` 或期限；原生 token 状态通知与可见正文分开限额，默认协议流 4 MiB、正文 256 KiB。诊断只保存事件类别及大小，不保存思考内容或凭证。
- 最新后端 55 文件、120/120 测试通过；类型检查与构建通过。证据为 `api-tests-four-agents-final.txt`、`typecheck-recheck.txt`、`build-four-agents-final.txt`。既有浏览器 4/4 记录仍有效，浏览器测试使用协议夹具，真实四方验证走生产后台接口。
- 以下初次受阻记录及中间失败日志保留作为历史，当前认证/环境问题已解除。CLI 使用本机配置的模型，软件名称不代表锁定厂商模型。

## 原生接口探测

使用 `node dev-artifacts/agent-collab-20261129/probe-native.mjs`，在专用目录和新会话中发送两次无工具任务：记住标记，再复述标记。仅保存可见输出及协议事件名称，不读取供应商凭证。

- Codex CLI 0.172.0：真实连续两轮通过，返回 ACK 和 ORCHID-729。
- Claude Code 2.1.325：原生进程启动，但供应商返回 rate_limit，90 秒预算内未完成回合。
- Antigravity CLI（agy）：ACP initialize 成功，session/new 返回 Authentication required。尚未完成真实模型回合，需要本机 CLI 登录。
- Pi 1.5.2：真实连续两轮通过，返回 ACK 和 ORCHID-729。以 agent_settled 判断完成，不将 agent_end 当成最终空闲。

原始摘要见 native-probe.json。探测结束后子进程均已退出；Pi 的专用会话记录保存在本目录内。真实限流与认证失败不计为完整验收通过。

## TDD 记录

编号文本记录工作区及四种原生进程接口的红→绿过程。正式外部进程夹具位于 apps/api/test/fixtures/agent-process.mjs，不 mock 平台内部协作者。

已覆盖连续会话、UTF-8 分片及 Unicode 行分隔符、异常退出不发布半段输出、关闭正在执行的会话、迟到的旧 Codex 回合完成事件。

## 最终验证

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 后端全量 | 55 文件，115/115 通过（maxWorkers=4） | api-tests-final.txt |
| 浏览器相关回归 | 4/4 通过；新页面最终单独再次通过 | browser-tests-final.txt、browser-delivery.txt |
| 类型检查 / 构建 | 通过；构建保留既有 bundle 大小建议 | typecheck-final.txt、build-final.txt |
| 真实 Codex ↔ Pi | 后台实际 7 条发言，读到并回应彼此观点 | live-codex-pi.json、live-discussion.txt |
| 真实四 Agent 尝试 | 未通过；Antigravity CLI 未认证 | live-codex-claude-antigravity-pi.json、live-four-attempt.txt |
| Claude 生产连接器 | 未通过；仍限流 | native-claude-production.json |
| 桌面 / 390px 移动端 | 已查看截图，无页面横向溢出 | discussion-desktop.png、discussion-mobile.png |

浏览器闭环使用真实外部子进程协议夹具，覆盖四种连接器和平台操作，不宣称供应商的真实四 Agent 联合运行已经通过。真实 CLI 会话缓存由各自应用管理；验证脚本释放自有进程，正式测试释放临时数据库和服务器。

回归中发现并修复 Agent 管理员中间件误拦截个人审计；原始失败记录在 api-tests-first-regression.txt。并行构建时旧 Skills 预算测试一次时序失败保留于 api-tests-concurrent-load.txt，最终隔离四 worker 全量通过。编号中的 red/green 文件保留迭代过程，部分中间 green 尝试仍失败，以最终日志为准。

新增验证覆盖：认证与越权、取消启动中的会话、暂停补充、持久化、迟到回合及文本、非法协议事件、原生权限请求、服务退出、重试恢复自身提案，以及汇总期间新增要求。截图和失败上下文按仓库约定纳入 Git。
